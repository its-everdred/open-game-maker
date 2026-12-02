import { afterEach, describe, expect, it, vi } from 'vitest';

import { asUser, installUsers, makeApp, makeDeps, type TestUser } from './helpers.js';
import { setPlayerCatalogue } from '../src/games/player-catalogue.js';
import { createGameRow } from '../src/games/games.js';
import { schema } from '@ogm/db';

const player: TestUser = {
  kind: 'user',
  userId: 'player',
  email: 'player@example.test',
  displayName: 'Player',
  familyId: 'family',
  platformRole: 'none',
  capability: 'player',
};
const creator: TestUser = { ...player, userId: 'creator', email: 'creator@example.test', capability: 'creator' };

afterEach(() => vi.unstubAllGlobals());

describe('web shell authorization', () => {
  it('refuses direct Player requests for creator pages before fetching the shell', async () => {
    const deps = makeDeps();
    deps.db
      .insert(schema.families)
      .values({ id: 'family', name: 'Family', ownerUserId: creator.userId, createdAt: '2026-01-01T00:00:00.000Z' })
      .run();
    const other = createGameRow(deps.db, {
      familyId: 'family',
      ownerId: creator.userId,
      title: 'Hidden Game',
      repoVisibility: 'private',
    });
    setPlayerCatalogue(deps.db, ['game']);
    installUsers(deps, [player, creator]);
    const { app } = await makeApp(deps);
    const getShell = vi.fn().mockResolvedValue(new Response('<html>app</html>'));
    vi.stubGlobal('fetch', getShell);
    for (const path of [
      '/new',
      '/new/',
      '/NEW',
      '/n%65w',
      '/admin/builds',
      '/g/game?mode=edit',
      '/G/game?mode=edit',
      '/g/game/versions',
      '/g/game/releases',
      '/g/game/merge/a',
      '/g/showcase/a',
      '/game/a/review/b',
      '/castle/review',
      '/castle/review/a',
      '/castle/edit',
      '/live/castle/ticket',
    ]) {
      const response = await app.request(`/api/v1/web-shell${path}`, { headers: asUser(player.userId) });
      expect(response.status, path).toBe(403);
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
    expect(getShell).not.toHaveBeenCalled();
    expect((await app.request('/api/v1/web-shell/g/other', { headers: asUser(player.userId) })).status).toBe(403);
    expect((await app.request(`/api/v1/web-shell/${other.slug}`, { headers: asUser(player.userId) })).status).toBe(403);
    expect((await app.request(`/api/v1/web-shell/play/${other.slug}`, { headers: asUser(player.userId) })).status).toBe(
      403,
    );
    expect((await app.request('/api/v1/web-shell/play/%68idden-game', { headers: asUser(player.userId) })).status).toBe(
      403,
    );
    expect((await app.request('/api/v1/web-shell/g/game?mode=edit', { headers: asUser(creator.userId) })).status).toBe(
      200,
    );
    expect((await app.request('/api/v1/web-shell/g/game', { headers: asUser(player.userId) })).status).toBe(200);
    expect(getShell).toHaveBeenCalledTimes(2);
  });

  it('allows catalogue games by slug and id while rejecting non-catalogue slugs', async () => {
    const deps = makeDeps();
    deps.db
      .insert(schema.families)
      .values({ id: 'family', name: 'Family', ownerUserId: creator.userId, createdAt: '2026-01-01' })
      .run();
    const game = createGameRow(deps.db, {
      familyId: 'family',
      ownerId: creator.userId,
      title: 'Catalogue Game',
      repoVisibility: 'private',
    });
    const other = createGameRow(deps.db, {
      familyId: 'family',
      ownerId: creator.userId,
      title: 'Other Game',
      repoVisibility: 'private',
    });
    setPlayerCatalogue(deps.db, [game.id]);
    installUsers(deps, [player, creator]);
    const { app } = await makeApp(deps);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>app</html>')));
    expect((await app.request(`/api/v1/web-shell/g/${game.id}`, { headers: asUser(player.userId) })).status).toBe(200);
    expect((await app.request(`/api/v1/web-shell/g/${game.slug}`, { headers: asUser(player.userId) })).status).toBe(
      200,
    );
    expect((await app.request(`/api/v1/web-shell/g/${other.slug}`, { headers: asUser(player.userId) })).status).toBe(
      403,
    );
  });

  it('serves the last good shell while an upstream refresh stalls', async () => {
    const deps = makeDeps();
    installUsers(deps, [creator]);
    const { app } = await makeApp(deps);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>cached</html>'))
      .mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    expect(await (await app.request('/api/v1/web-shell/join/token')).text()).toBe('<html>cached</html>');
    expect(await (await app.request('/api/v1/web-shell/signin')).text()).toBe('<html>cached</html>');
  });

  it('replaces the cached shell after a successful refresh', async () => {
    const deps = makeDeps();
    const { app } = await makeApp(deps);
    let resolve!: (response: Response) => void;
    const pending = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('old'))
      .mockReturnValueOnce(pending)
      .mockResolvedValue(new Response('new'));
    vi.stubGlobal('fetch', fetch);
    expect(await (await app.request('/api/v1/web-shell/signin')).text()).toBe('old');
    expect(await (await app.request('/api/v1/web-shell/signin')).text()).toBe('old');
    resolve(new Response('new'));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await pending;
    await vi.waitFor(async () => expect(await (await app.request('/api/v1/web-shell/signin')).text()).toBe('new'));
  });

  it('fails closed if the app shell cannot be fetched', async () => {
    const deps = makeDeps();
    installUsers(deps, [creator]);
    const { app } = await makeApp(deps);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('unavailable')));
    const response = await app.request('/api/v1/web-shell/new', { headers: asUser(creator.userId) });
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
