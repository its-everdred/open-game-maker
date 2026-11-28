import { schema } from '@ogm/db';
import { describe, expect, it } from 'vitest';

import { createGameRow } from '../src/games/games.js';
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
    const { app } = await makeApp(deps);
    for (const body of [{ title: 'Changed' }, { releaseState: 'coming_soon' }]) {
      const response = await app.request(`/api/v1/games/${game.id}`, {
        method: 'PATCH',
        headers: { ...asUser(player.userId), 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(403);
    }
  });
});
