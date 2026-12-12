import { schema } from '@ogm/db';
import type { CatalogIndex } from '@ogm/asset-cards';
import { expect, it, vi } from 'vitest';

import { createApp } from '../src/app/app.js';
import { allowlistRoutes, prefix } from '../src/asset-allowlist/routes.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

it('serves authorized game-scoped taxonomy counts with pack exclusions', async () => {
  const creator = 'u_01K8Z6Y7X8P9Q0R1S2T3V4W5X7';
  const other = 'u_01K8Z6Y7X8P9Q0R1S2T3V4W5X8';
  const game = 'g_01K8Z6Y7X8P9Q0R1S2T3V4W5X9';
  const deps = makeDeps();
  installUsers(
    deps,
    [creator, other].map((userId) => ({
      kind: 'user' as const,
      userId,
      email: `${userId}@example.test`,
      displayName: 'Creator',
      platformRole: 'none' as const,
      capability: 'creator' as const,
    })),
  );
  deps.db
    .insert(schema.games)
    .values({
      id: game,
      ownerId: creator,
      slug: 'sample',
      githubOwner: 'example',
      githubRepo: 'repo',
      githubPath: 'games/sample',
      title: 'Sample',
      visibility: 'private',
      repoVisibility: 'private',
      createdAt: '2026-11-01T00:00:00.000Z',
    })
    .run();
  const asset = {
    kind: 'sprite',
    style: 'pixel-art',
    license: 'CC0-1.0',
    pack: { id: 'pack' },
    previews: {},
    tags: [],
    usedIn: [],
    clips: [],
  };
  const catalog = {
    assets: [
      { ...asset, id: 'one' },
      { ...asset, id: 'two' },
      { ...asset, id: 'three', pack: { id: 'other' } },
    ],
    packs: [],
  } as unknown as CatalogIndex;
  const execute = vi.fn(async () => ({
    ok: true as const,
    sha: 'commit',
    allowlist: { version: 1 as const, assets: [{ id: 'three', addedBy: creator }] },
    packRules: { version: 1 as const, packs: [{ id: 'pack', addedBy: creator }], excluded: ['two'] },
    decisions: {
      version: 1 as const,
      assets: [
        {
          id: 'two',
          state: 'disliked' as const,
          at: '2026-12-11T20:00:00.000Z',
          decidedBy: creator,
          note: 'Too loud',
          sourceCard: 'review-42',
        },
      ],
    },
  }));
  const app = createApp(deps);
  app.route(
    prefix,
    allowlistRoutes(
      async () => catalog,
      () => ({ execute }),
    ),
  );
  const url = `/api/v1/games/${game}/assets/taxonomy`;
  expect((await app.request(url)).status).toBe(401);
  expect((await app.request(url, { headers: asUser(other) })).status).toBe(404);
  const response = await app.request(url, { headers: asUser(creator) });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ scope: 'allowed', total: 2, version: 1 });
  const all = await app.request(`${url}?scope=all`, { headers: asUser(creator) });
  expect(await all.json()).toMatchObject({ scope: 'all', total: 3 });
  const disliked = await app.request(`${url}?scope=all&state=disliked`, { headers: asUser(creator) });
  expect(await disliked.json()).toMatchObject({ scope: 'all', total: 1 });
  const notYet = await app.request(`${url}?scope=all&state=not-yet`, { headers: asUser(creator) });
  expect(await notYet.json()).toMatchObject({ scope: 'all', total: 0 });
  const allowedState = await app.request(`${url}?scope=all&state=allowed`, { headers: asUser(creator) });
  expect(await allowedState.json()).toMatchObject({ scope: 'all', total: 2 });
  expect((await app.request(`${url}?view=unknown`, { headers: asUser(creator) })).status).toBe(400);
  const decisionUrl = `/api/v1/games/${game}/assets/decisions`;
  expect((await app.request(`${decisionUrl}?id=one`, { headers: asUser(other) })).status).toBe(404);
  const states = await app.request(`${decisionUrl}?id=one&id=two`, { headers: asUser(creator) });
  expect(await states.json()).toMatchObject({
    assets: [
      { id: 'one', state: 'allowed', at: null },
      { id: 'two', state: 'disliked', at: '2026-12-11T20:00:00.000Z', note: 'Too loud', sourceCard: 'review-42' },
    ],
  });
  const decision = await app.request(decisionUrl, {
    method: 'PATCH',
    headers: { ...asUser(creator), 'content-type': 'application/json' },
    body: JSON.stringify({ ids: ['one'], state: 'disliked', note: 'Wrong tone', sourceCard: 'review-42' }),
  });
  expect(decision.status).toBe(200);
  expect(execute).toHaveBeenLastCalledWith(
    expect.objectContaining({
      removals: ['one'],
      exclusions: ['one'],
      decisions: [
        expect.objectContaining({
          id: 'one',
          state: 'disliked',
          note: 'Wrong tone',
          sourceCard: 'review-42',
          at: expect.any(String),
        }),
      ],
    }),
  );
}, 60_000);
