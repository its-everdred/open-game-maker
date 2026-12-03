import { describe, expect, it } from 'vitest';
import { schema } from '@ogm/db';
import { createGameRow } from '../src/games/games.js';
import { asUser, installUsers, makeApp, makeDeps, type TestUser } from './helpers.js';

const qa: TestUser = {
  kind: 'user',
  userId: 'u-qa',
  displayName: 'QA',
  email: 'qa@example.test',
  familyId: '',
  platformRole: 'qa',
  capability: 'creator',
};
const owner: TestUser = {
  kind: 'user',
  userId: 'u-owner',
  displayName: 'Owner',
  email: 'owner@example.test',
  familyId: 'f-owner',
  platformRole: 'none',
  capability: 'creator',
};

describe('QA read-only access', () => {
  it('lists and opens another family’s game while refusing mutations', async () => {
    const deps = makeDeps();
    installUsers(deps, [qa, owner]);
    deps.db
      .insert(schema.user)
      .values({
        id: qa.userId,
        name: 'QA',
        email: qa.email,
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .run();
    deps.db
      .insert(schema.families)
      .values({ id: owner.familyId, name: 'Family', ownerUserId: owner.userId, createdAt: '2026-01-01' })
      .run();
    const game = createGameRow(deps.db, {
      familyId: owner.familyId,
      ownerId: owner.userId,
      title: 'Private',
      repoVisibility: 'private',
    });
    const { app } = await makeApp(deps);
    const headers = asUser(qa.userId);
    expect(
      (
        await app.request('/api/v1/me/name', {
          method: 'PATCH',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'QA Player' }),
        })
      ).status,
    ).toBe(200);
    expect(deps.db.select().from(schema.user).get()?.name).toBe('QA Player');
    const list = await app.request('/api/v1/games', { headers });
    expect(list.status).toBe(200);
    expect(((await list.json()) as { games: { id: string }[] }).games.map((item) => item.id)).toContain(game.id);
    expect((await app.request(`/api/v1/games/${game.id}`, { headers })).status).toBe(200);
    expect((await app.request(`/api/v1/games/${game.id}/releases`, { headers })).status).toBe(200);
    expect((await app.request(`/api/v1/games/${game.id}/publish-checks`, { headers })).status).toBe(200);
    expect((await app.request(`/api/v1/games/${game.id}/builds`, { headers })).status).toBe(200);
    expect((await app.request(`/api/v1/games/${game.id}/editor/scenes/main`, { headers })).status).toBe(404);
    expect((await app.request(`/api/v1/games/${game.id}/branches/main/reapply/build`, { headers })).status).toBe(403);
    expect(deps.db.select().from(schema.sceneHeads).all()).toHaveLength(0);
    expect(deps.db.select().from(schema.sceneRevisions).all()).toHaveLength(0);
    for (const [method, path] of [
      ['PATCH', `/api/v1/games/${game.id}`],
      ['DELETE', `/api/v1/games/${game.id}`],
      ['DELETE', `/api/v1/internal/admin/games/${game.id}/prune-failed`],
      ['POST', `/api/v1/admin/games/${game.id}/delist`],
      ['POST', `/api/v1/games/${game.id}/publish`],
      ['POST', `/api/v1/games/${game.id}/play`],
      ['POST', `/api/v1/games/${game.id}/rollback`],
      ['PUT', `/api/v1/games/${game.id}/access/person@example.test`],
      ['PATCH', '/api/v1/admin/settings'],
      ['POST', '/api/v1/jobs'],
      ['POST', '/api/v1/games'],
      ['POST', '/api/v1/families'],
    ]) {
      expect((await app.request(path!, { method, headers })).status, `${method} ${path}`).toBe(403);
    }
  }, 60_000);
});
