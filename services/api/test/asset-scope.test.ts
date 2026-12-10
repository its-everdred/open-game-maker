import { expect, it, vi } from 'vitest';
import { schema } from '@ogm/db';
import type { CatalogIndex } from '@ogm/asset-cards';
import { EMPTY_ASSET_SCOPE, type AssetScope } from '@ogm/contracts';

import { createApp } from '../src/app/app.js';
import { assetScopeRoutes, prefix } from '../src/asset-scope/routes.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

const creator = 'u_01K8Z6Y7X8P9Q0R1S2T3V4W5X7';
const other = 'u_01K8Z6Y7X8P9Q0R1S2T3V4W5X8';
const game = 'g_01K8Z6Y7X8P9Q0R1S2T3V4W5X9';
const url = `/api/v1/games/${game}/assets/scope`;

it('shows the scope with its options and lets only the editor replace it', async () => {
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
  const pack = (id: string, vendor: string, artist: string, styles: string[], subpacks: string[] = []) => ({
    id,
    vendor,
    title: id,
    counts: { model: 2 },
    artist,
    styles,
    subpacks,
  });
  const index = {
    assets: [
      {
        id: 't1:kenney-castle-kit/walls/wall-a@1',
        pack: { id: 'kenney-castle-kit' },
        previews: { thumb: '/api/catalog/assets/wall/media/thumb' },
      },
      { id: 't1:kenney-castle-kit/towers/tower@1', pack: { id: 'kenney-castle-kit' }, previews: {} },
      {
        id: 't1:kenney-castle-kit@1',
        cardType: 'collection',
        pack: { id: 'kenney-castle-kit' },
        previews: { specimen: '/api/catalog/assets/kit/media/specimen' },
      },
    ],
    packs: [
      pack('kenney-castle-kit', 'Kenney', 'kenney', ['kenney-lowpoly-3d'], ['kenney-castle-kit/walls']),
      pack('kenney-tiny-dungeon', 'Kenney', 'kenney', ['kenney-tiny']),
      pack('kaykit-dungeon-pack', 'KayKit', 'kaykit', ['kaykit']),
    ],
  } as unknown as CatalogIndex;
  let stored: AssetScope = EMPTY_ASSET_SCOPE;
  const execute = vi.fn(async (op: { scope?: AssetScope }) => {
    if (op.scope) stored = op.scope;
    return { ok: true as const, sha: 'commit', allowlist: { version: 1 as const, assets: [] }, scope: stored };
  });
  const app = createApp(deps);
  app.route(
    prefix,
    assetScopeRoutes(
      async () => index,
      () => ({ execute }),
    ),
  );
  const put = (user: string, scope: unknown) =>
    app.request(url, {
      method: 'PUT',
      headers: { ...asUser(user), 'content-type': 'application/json' },
      body: JSON.stringify({ scope }),
    });

  expect((await app.request(url)).status).toBe(401);
  const shown = await app.request(url, { headers: asUser(creator) });
  expect(shown.status).toBe(200);
  const view = (await shown.json()) as Record<string, unknown>;
  expect(view).toMatchObject({
    gameSlug: 'sample',
    scope: EMPTY_ASSET_SCOPE,
    resolved: { packs: ['kaykit-dungeon-pack', 'kenney-castle-kit', 'kenney-tiny-dungeon'] },
    artists: [
      { id: 'kaykit', label: 'KayKit', packs: 1, assets: 2 },
      { id: 'kenney', label: 'Kenney', packs: 2, assets: 4 },
    ],
  });
  expect((view.packs as { id: string }[]).find((item) => item.id === 'kenney-castle-kit')).toMatchObject({
    subpacks: [{ id: 'kenney-castle-kit/walls', label: 'walls', assets: 1 }],
    previews: { specimen: '/api/catalog/assets/kit/media/specimen' },
  });
  expect(execute).toHaveBeenCalledWith(expect.objectContaining({ includeScope: true, gameId: game }));

  const kenney3d: AssetScope = {
    ...EMPTY_ASSET_SCOPE,
    include: { ...EMPTY_ASSET_SCOPE.include, artists: ['kenney'], styles: ['kenney-lowpoly-3d'] },
  };
  expect((await put(other, kenney3d)).status).toBe(404);
  expect((await put(creator, { ...kenney3d, extra: true })).status).toBe(400);
  const typo = await put(creator, { ...kenney3d, include: { ...kenney3d.include, artists: ['kenny'] } });
  expect(typo.status).toBe(400);
  expect(await typo.json()).toEqual({ error: 'unknown_scope_id', ids: ['kenny'] });
  expect(execute.mock.calls.some(([op]) => op.scope)).toBe(false);

  const saved = await put(creator, kenney3d);
  expect(saved.status).toBe(200);
  expect(await saved.json()).toMatchObject({ scope: kenney3d, resolved: { packs: ['kenney-castle-kit'] } });
  expect(execute).toHaveBeenLastCalledWith({
    kind: 'update_asset_allowlist',
    gameId: game,
    additions: [],
    removals: [],
    includeScope: true,
    scope: kenney3d,
  });
});
