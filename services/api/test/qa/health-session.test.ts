import { describe, expect, it, vi } from 'vitest';
import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { listAllowedUsers, roleForEmail, setAllowedRole } from '../../src/auth/allow-list.js';
import { authContextFor } from '../../src/auth/routes.js';
import { INTERNAL_TOKEN, makeApp, makeDeps } from '../helpers.js';

describe('health sessions', () => {
  it('retains a provisioned account if session minting fails so the next run can retry', async () => {
    const deps = makeDeps();
    const { app } = await makeApp(deps);
    const auth = authContextFor(deps)!;
    const context = await auth.auth.$context;
    const mint = vi.spyOn(context.internalAdapter, 'createSession').mockRejectedValueOnce(new Error('temporary'));
    const request = () =>
      app.request('/internal/qa/health-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-ogm-internal': INTERNAL_TOKEN },
        body: JSON.stringify({ email: 'retry@example.test', role: 'qa' }),
      });
    expect((await request()).status).toBe(500);
    expect(roleForEmail(deps.db, 'retry@example.test')).toBe('qa');
    expect((await request()).status).toBe(200);
    mint.mockRestore();
  }, 60_000);
  it('creates a dedicated QA session, refuses existing accounts, and reuses only its own account', async () => {
    const deps = makeDeps();
    const { app } = await makeApp(deps);
    const body = JSON.stringify({ email: 'health@example.test', role: 'qa' });
    const request = (headers: Record<string, string> = {}) =>
      app.request('/internal/qa/health-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body,
      });
    expect((await request()).status).toBe(401);
    const response = await request({ 'x-ogm-internal': INTERNAL_TOKEN });
    expect(response.status).toBe(200);
    const session = (await response.json()) as { cookie: { name: string; value: string } };
    const me = await app.request('/api/v1/me', {
      headers: { cookie: `${session.cookie.name}=${session.cookie.value}` },
    });
    expect(await me.json()).toMatchObject({ platformRole: 'qa', capability: 'creator' });
    expect(roleForEmail(deps.db, 'health@example.test')).toBe('qa');
    expect(listAllowedUsers(deps.db).find((user) => user.email === 'health@example.test')?.role).toBe('qa');
    expect(setAllowedRole(deps.db, 'health@example.test', 'maker')).toBe(false);
    expect(roleForEmail(deps.db, 'health@example.test')).toBe('qa');
    expect((await request({ 'x-ogm-internal': INTERNAL_TOKEN })).status).toBe(200);
    deps.db
      .insert(schema.allowedUsers)
      .values({ email: 'existing@example.test', role: 'admin', addedBy: 'test', addedAt: '2026-01-01' })
      .run();
    const collision = await app.request('/internal/qa/health-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ogm-internal': INTERNAL_TOKEN },
      body: JSON.stringify({ email: 'existing@example.test', role: 'qa' }),
    });
    expect(collision.status).toBe(409);
    const creator = await app.request('/internal/qa/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ogm-internal': INTERNAL_TOKEN },
      body: JSON.stringify({ email: 'fixture-owner@example.test' }),
    });
    const { gameId } = (await creator.json()) as { gameId: string };
    const family = await app.request('/internal/qa/health-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ogm-internal': INTERNAL_TOKEN },
      body: JSON.stringify({ email: 'family@example.test', role: 'family', gameId }),
    });
    expect(family.status).toBe(200);
    const familySession = (await family.json()) as { cookie: { name: string; value: string } };
    const familyMe = await app.request('/api/v1/me', {
      headers: { cookie: `${familySession.cookie.name}=${familySession.cookie.value}` },
    });
    const game = deps.db
      .select()
      .from(schema.games)
      .all()
      .find((item) => item.id === gameId);
    expect(await familyMe.json()).toMatchObject({ capability: 'player' });
    // /me no longer reports a family (core#2272); the health account still joins the game's family row.
    expect(deps.db.select().from(schema.familyMembers).all()).toContainEqual(
      expect.objectContaining({ familyId: game?.familyId, role: 'member' }),
    );
    deps.sqlite.pragma('foreign_keys = OFF');
    deps.db.delete(schema.allowedUsers).where(eq(schema.allowedUsers.email, 'health@example.test')).run();
    expect(roleForEmail(deps.db, 'health@example.test')).toBeNull();
    deps.sqlite.pragma('foreign_keys = ON');
  }, 60_000);
});
