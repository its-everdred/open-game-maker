import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { createGameRow } from '../src/games/games.js';
import { setPlayerCatalogue } from '../src/games/player-catalogue.js';
import { asUser, installUsers, makeApp, makeDeps, type TestUser } from './helpers.js';

describe('player access to an owned game', () => {
  it('refuses editing and release changes after the owner becomes a player', async () => {
    const deps = makeDeps();
    const player: TestUser = {
      kind: 'user',
      userId: 'player',
      displayName: 'Player',
      email: 'player@example.test',
      familyId: 'family',
      platformRole: 'none',
      capability: 'player',
    };
    installUsers(deps, [player]);
    deps.db
      .insert(schema.families)
      .values({ id: 'family', name: 'Family', ownerUserId: player.userId, createdAt: '2026-01-01T00:00:00.000Z' })
      .run();
    const game = createGameRow(deps.db, {
      familyId: 'family',
      ownerId: player.userId,
      title: 'Owned game',
      repoVisibility: 'private',
    });
    setPlayerCatalogue(deps.db, [game.id]);
    const { app } = await makeApp(deps);
    for (const body of [{ title: 'Changed' }, { releaseState: 'coming_soon' }]) {
      const response = await app.request(`/api/v1/games/${game.id}`, {
        method: 'PATCH',
        headers: { ...asUser(player.userId), 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(403);
    }
    const list = (await (await app.request('/api/v1/games', { headers: asUser(player.userId) })).json()) as {
      games: { canManageAccess: boolean; canManageRelease: boolean; canEdit: boolean }[];
    };
    expect(list.games[0]).toMatchObject({ canManageAccess: false, canManageRelease: false, canEdit: false });
  });

  it('shows only catalogue games, including a private cross-family game, and refuses queues', async () => {
    const deps = makeDeps();
    const player: TestUser = {
      kind: 'user',
      userId: 'player',
      displayName: 'Player',
      email: 'player@example.test',
      familyId: 'family',
      platformRole: 'none',
      capability: 'player',
    };
    const admin: TestUser = {
      ...player,
      userId: 'admin',
      email: 'admin@example.test',
      platformRole: 'admin',
      capability: 'creator',
    };
    installUsers(deps, [player, admin]);
    deps.db
      .insert(schema.families)
      .values({ id: 'family', name: 'Family', ownerUserId: player.userId, createdAt: '2026-01-01T00:00:00.000Z' })
      .run();
    deps.db
      .insert(schema.families)
      .values({ id: 'other-family', name: 'Other', ownerUserId: 'creator', createdAt: '2026-01-01T00:00:00.000Z' })
      .run();
    const games = ['First', 'Second', 'Other'].map((title, index) =>
      createGameRow(deps.db, {
        familyId: index === 1 ? 'other-family' : 'family',
        ownerId: 'creator',
        title,
        repoVisibility: 'private',
      }),
    );
    for (const game of [games[0]!, games[2]!])
      deps.db.update(schema.games).set({ visibility: 'listed' }).where(eq(schema.games.id, game.id)).run();
    deps.db.insert(schema.gameEarlyAccess).values({ gameId: games[2]!.id, userId: player.userId }).run();
    const { app } = await makeApp(deps);
    const headers = asUser(player.userId);
    expect((await app.request(`/api/v1/games/${games[0]!.id}`, { headers })).status).toBe(403);
    deps.db.insert(schema.appMeta).values({ key: 'player_catalogue:games', value: '{invalid' }).run();
    expect((await app.request(`/api/v1/games/${games[0]!.id}`, { headers })).status).toBe(403);
    const catalogue = { gameIds: games.slice(0, 2).map((game) => game.id) };
    const put = (userId: string) =>
      app.request('/api/v1/admin/player-catalogue', {
        method: 'PUT',
        headers: { ...asUser(userId), 'content-type': 'application/json' },
        body: JSON.stringify(catalogue),
      });
    expect((await put(player.userId)).status).toBe(403);
    expect((await put(admin.userId)).status).toBe(200);
    const invalid = await app.request('/api/v1/admin/player-catalogue', {
      method: 'PUT',
      headers: { ...asUser(admin.userId), 'content-type': 'application/json' },
      body: JSON.stringify({ gameIds: ['missing'] }),
    });
    expect(invalid.status).toBe(404);
    expect(
      await (await app.request('/api/v1/admin/player-catalogue', { headers: asUser(admin.userId) })).json(),
    ).toMatchObject(catalogue);
    const list = await app.request('/api/v1/games', { headers });
    expect(list.status).toBe(200);
    const body = (await list.json()) as { games: { id: string }[] };
    expect(body.games.map((game) => game.id).sort()).toEqual(
      games
        .slice(0, 2)
        .map((game) => game!.id)
        .sort(),
    );
    deps.db
      .insert(schema.user)
      .values({
        id: player.userId,
        email: player.email,
        name: 'Player',
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .run();
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: games[1]!.id,
        email: player.email,
        access: 'hide',
        updatedBy: 'creator',
        updatedAt: new Date().toISOString(),
      })
      .run();
    const hiddenList = (await (await app.request('/api/v1/games', { headers })).json()) as { games: { id: string }[] };
    expect(hiddenList.games.map((game) => game.id)).not.toContain(games[1]!.id);
    deps.db.delete(schema.gameAccess).where(eq(schema.gameAccess.gameId, games[1]!.id)).run();
    for (const game of games.slice(0, 2))
      expect((await app.request(`/api/v1/games/${game!.id}`, { headers })).status).toBe(200);
    expect((await app.request(`/api/v1/games/${games[2]!.id}`, { headers })).status).toBe(403);
    expect((await app.request(`/api/v1/games/resolve/${games[2]!.slug}`, { headers })).status).toBe(403);
    expect((await app.request(`/api/v1/jobs?gameId=${games[0]!.id}`, { headers })).status).toBe(403);
    expect(await (await app.request('/api/v1/jobs?state=active', { headers })).json()).toEqual({ jobs: [] });
  });
});
