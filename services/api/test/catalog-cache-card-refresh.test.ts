import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ load: vi.fn(), indexes: new Map<string, object>(), failNext: false }));
vi.mock('@ogm/asset-cards', async (original) => ({
  ...(await original<typeof import('@ogm/asset-cards')>()),
  loadCatalog: mocks.load,
}));
vi.mock('../src/catalog/card-index-cache.js', async (original) => ({
  ...(await original<typeof import('../src/catalog/card-index-cache.js')>()),
  sharedCardIndex: async (root: string) => {
    const info = statSync(join(root, 'index', 'cards.index.json'));
    const key = `${info.ino}:${info.ctimeMs}`;
    if (!mocks.indexes.has(key)) mocks.indexes.set(key, {});
    return mocks.indexes.get(key);
  },
  isSharedCardIndexCurrent: async (root: string, index: object, stamp: string) => {
    if (mocks.failNext) {
      mocks.failNext = false;
      throw new Error('index temporarily unavailable');
    }
    const info = statSync(join(root, 'index', 'cards.index.json'));
    const key = `${info.ino}:${info.ctimeMs}`;
    return mocks.indexes.get(key) === index && `${info.ino}:${info.mtimeMs}:${info.ctimeMs}:${info.size}` === stamp;
  },
}));

import { catalogCache } from '../src/catalog/cache.js';

it('does not rebuild twice when a stable card refresh replaces its own index', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-card-refresh-'));
  try {
    const cards = join(root, 'packs', 'sample', 'cards');
    mkdirSync(cards, { recursive: true });
    mkdirSync(join(root, 'index'));
    const index = join(root, 'index', 'cards.index.json');
    const card = join(cards, 'item.card.json');
    writeFileSync(index, '{}');
    writeFileSync(card, '{}');
    writeFileSync(join(root, 'catalog.json'), '{"packs":[]}');
    // Initial stability checking uses real filesystem ctime, not the injected cache clock.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const projection = { packs: [], assets: [], uncardedRoots: [] };
    mocks.load.mockImplementation(async (_root, _existing, loadIndex) => {
      if (mocks.load.mock.calls.length === 2) {
        const replacement = join(root, 'index', 'replacement.json');
        writeFileSync(replacement, '{"rebuilt":true}');
        renameSync(replacement, index);
      }
      await loadIndex(root);
      return projection;
    });
    let clock = 0;
    let reads = 0;
    const load = catalogCache(root, () => {
      reads++;
      return clock;
    });
    await load();
    writeFileSync(card, '{"changed":true}');
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(3));
    expect(mocks.load).toHaveBeenCalledTimes(2);
    clock = 12000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(5));
    expect(mocks.load).toHaveBeenCalledTimes(2);

    // A different index replacing the one the loader consumed still needs a retry.
    mocks.load.mockImplementationOnce(async (_root, _existing, loadIndex) => {
      const rebuilt = join(root, 'index', 'rebuilt.json');
      writeFileSync(rebuilt, '{"rebuilt":2}');
      renameSync(rebuilt, index);
      await loadIndex(root);
      const concurrent = join(root, 'index', 'concurrent.json');
      writeFileSync(concurrent, '{"external":true}');
      renameSync(concurrent, index);
      return projection;
    });
    writeFileSync(card, '{"changed":2}');
    clock = 18000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(7));
    clock = 24000;
    await load();
    await vi.waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(4));
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(9));

    // A failed verification must not discard an otherwise completed refresh.
    const nextProjection = { packs: [], assets: [{ id: 'new' }], uncardedRoots: [] };
    mocks.load.mockImplementationOnce(async (_root, _existing, loadIndex) => {
      const rebuilt = join(root, 'index', 'rebuilt-again.json');
      writeFileSync(rebuilt, '{"rebuilt":3}');
      renameSync(rebuilt, index);
      await loadIndex(root);
      mocks.failNext = true;
      return nextProjection;
    });
    writeFileSync(card, '{"changed":3}');
    clock = 30000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(11));
    expect(await load()).toBe(nextProjection);
  } finally {
    mocks.load.mockReset();
    mocks.indexes.clear();
    mocks.failNext = false;
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
