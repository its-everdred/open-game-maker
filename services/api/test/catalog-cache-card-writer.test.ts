import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ load: vi.fn(), indexCalls: 0, onFirstIndex: () => {} }));
vi.mock('@ogm/asset-cards', async (original) => ({
  ...(await original<typeof import('@ogm/asset-cards')>()),
  loadCatalog: mocks.load,
}));
// The first card index loads; every later one is a full rebuild that a busy
// card writer keeps in flight for longer than any request may wait.
vi.mock('../src/catalog/card-index-cache.js', async (original) => ({
  ...(await original<typeof import('../src/catalog/card-index-cache.js')>()),
  sharedCardIndex: async () => {
    if (++mocks.indexCalls > 1) return new Promise(() => {});
    mocks.onFirstIndex();
    return {};
  },
}));

import { createApp } from '../src/app/app.js';
import { catalogCache } from '../src/catalog/cache.js';
import { catalogRoutes, prefix } from '../src/catalog/routes.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

const within = <T>(request: Promise<T>, ms: number) =>
  Promise.race([request, new Promise<'timed out'>((resolve) => setTimeout(() => resolve('timed out'), ms))]);

it('serves the loaded catalogue while a card writer forces index rebuilds', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-card-writer-'));
  try {
    const card = join(root, 'packs', 'sample', 'cards', 'item.card.json');
    mkdirSync(join(root, 'packs', 'sample', 'cards'), { recursive: true });
    mkdirSync(join(root, 'index'));
    writeFileSync(join(root, 'index', 'cards.index.json'), '{}');
    writeFileSync(join(root, 'catalog.json'), '{"packs":[]}');
    writeFileSync(card, '{"v":0}');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    // The carding job changes a card while the first projection loads.
    mocks.onFirstIndex = () => writeFileSync(card, '{"v":1}');
    mocks.load.mockImplementation(async (_root, _existing, loadIndex) => {
      await loadIndex(root);
      return { generation: 'first', packs: [], assets: [], uncardedRoots: [] };
    });
    let clock = 0;
    const deps = makeDeps();
    installUsers(deps, [
      {
        kind: 'user',
        userId: 'u_cards',
        email: 'cards@example.test',
        displayName: 'Cards',
        familyId: null,
        platformRole: 'none',
        capability: 'creator',
      },
    ]);
    const app = createApp(deps);
    app.route(prefix, catalogRoutes({ assetsRoot: root, assets: catalogCache(root, () => clock) }));
    const identity = () => app.request('/api/catalog/identity', { headers: asUser('u_cards') });

    // The first load must not wait for a second rebuild to prove itself stable.
    const cold = await within(identity(), 3000);
    expect(cold).not.toBe('timed out');
    expect((cold as Response).status).toBe(200);
    expect(await (cold as Response).json()).toMatchObject({ generation: 'first' });

    // Another card change starts a background rebuild; requests keep the previous projection.
    writeFileSync(card, '{"v":2}');
    clock = 6000;
    const warm = await within(identity(), 3000);
    expect(warm).not.toBe('timed out');
    expect((warm as Response).status).toBe(200);
    expect(await (warm as Response).json()).toMatchObject({ generation: 'first' });
    // A second matching observation starts the rebuild, which never finishes here.
    await vi.waitFor(async () => {
      clock += 6000;
      expect((await identity()).status).toBe(200);
      expect(mocks.load).toHaveBeenCalledTimes(2);
    });
    const during = await within(identity(), 3000);
    expect(during).not.toBe('timed out');
    expect(await (during as Response).json()).toMatchObject({ generation: 'first' });
  } finally {
    mocks.load.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
