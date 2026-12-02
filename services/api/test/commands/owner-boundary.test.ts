import { describe, expect, it } from 'vitest';

import { asUser, installUsers, makeApp, makeDeps } from '../helpers.js';

describe('Command access', () => {
  it('rejects anonymous users, players, and non-owner creators on every Command entry point', async () => {
    const deps = makeDeps();
    deps.config.instanceOwnerId = 'owner';
    installUsers(deps, [
      {
        kind: 'user',
        userId: 'player',
        familyId: 'f',
        platformRole: 'none',
        capability: 'player',
        email: 'player@example.test',
      },
      {
        kind: 'user',
        userId: 'creator',
        familyId: 'f',
        platformRole: 'none',
        capability: 'creator',
        email: 'creator@example.test',
      },
    ]);
    const { app } = await makeApp(deps);
    const routes = [
      ['GET', '/api/v1/games/g/commands'],
      ['GET', '/api/v1/me/commands'],
      ['GET', '/api/v1/games/g/reviews'],
      ['GET', '/api/v1/games/g/review-drafts'],
      ['PUT', '/api/v1/games/g/review-drafts/key'],
      ['POST', '/api/v1/games/g/commands/c/missing-media'],
      ['POST', '/api/v1/games/g/commands/c/answer'],
      ['GET', '/api/v1/jobs/j/commands/budget'],
      ['POST', '/api/v1/jobs/j/commands/c/answer'],
      ['POST', '/api/v1/jobs/j/commands/c/skip'],
      ['POST', '/api/v1/jobs/j/decide'],
      ['POST', '/api/v1/games/g/review-rounds/r/missing-media'],
      ['POST', '/api/v1/games/g/review-rounds/r/answer'],
      ['POST', '/api/v1/games/g/previews/1/answer'],
    ] as const;
    for (const [method, path] of routes) {
      expect((await app.request(path, { method })).status, path).toBe(401);
      for (const user of ['player', 'creator']) {
        expect((await app.request(path, { method, headers: asUser(user) })).status, `${user}: ${path}`).toBe(403);
      }
    }
  }, 120_000);
});
