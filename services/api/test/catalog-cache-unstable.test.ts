import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { WorkerOptions } from 'node:worker_threads';

import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loads: vi.fn(), cardFileGroups: vi.fn(), catalogScans: 0, index: {} }));

vi.mock('node:worker_threads', async (original) => {
  const actual = await original<typeof import('node:worker_threads')>();
  return {
    ...actual,
    Worker: class extends actual.Worker {
      constructor(filename: string | URL, options?: WorkerOptions) {
        if (options?.workerData?.kind === 'catalog-metadata' && options.workerData.catalog) mocks.catalogScans++;
        super(filename, options);
      }
    },
  };
});

vi.mock('@ogm/asset-cards', async (importOriginal) => {
  const original = await importOriginal<typeof import('@ogm/asset-cards')>();
  return {
    ...original,
    cardFileGroups: mocks.cardFileGroups,
    loadCatalog: mocks.loads,
  };
});
vi.mock('../src/catalog/card-index-cache.js', async (original) => ({
  ...(await original<typeof import('../src/catalog/card-index-cache.js')>()),
  sharedCardIndex: async () => mocks.index,
}));
vi.mock('../src/catalog/card-state.js', () => ({ cardState: async () => 'stable' }));

import { catalogCache } from '../src/catalog/cache.js';

it('waits for changing inputs to settle before rebuilding an unstable catalog', async () => {
  const root = mkdtempSync(join(tmpdir(), 'unstable-catalog-'));
  try {
    const catalog = join(root, 'catalog.json');
    writeFileSync(catalog, 'initial');
    mocks.cardFileGroups.mockImplementation(async function* () {
      yield [];
    });
    const projection = { packs: [], assets: [{ id: 'asset', usedIn: [] }], uncardedRoots: [] };
    mocks.loads.mockImplementation(async (_root, _index, loadIndex) => {
      await loadIndex(root);
      if (mocks.loads.mock.calls.length === 1) {
        writeFileSync(
          join(root, 'index', 'used-in.json'),
          JSON.stringify({
            version: 1,
            games: { first: { sha: null, builtAt: '', assets: { asset: [{ file: 'first.ts', line: 1 }] } } },
          }),
        );
      }
      if (mocks.loads.mock.calls.length === 2) writeFileSync(catalog, 'changed during rebuild');
      return projection;
    });
    let clock = 0;
    const now = vi.fn(() => clock);
    const load = catalogCache(root, now);
    await load();
    expect(mocks.loads).toHaveBeenCalledTimes(1);
    expect(mocks.catalogScans).toBe(1);

    writeFileSync(catalog, 'first change');
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(now).toHaveBeenCalledTimes(3));
    expect(mocks.loads).toHaveBeenCalledTimes(1);
    expect(mocks.catalogScans).toBe(2);
    expect(projection.assets[0]?.usedIn).toEqual([{ game: 'first', file: 'first.ts', line: 1 }]);

    clock = 12000;
    await load();
    await vi.waitFor(() => expect(mocks.loads).toHaveBeenCalledTimes(2));
    // The cache records its refresh time after the background load completes.
    await vi.waitFor(() => expect(now).toHaveBeenCalledTimes(5));

    writeFileSync(catalog, 'changed again during intake');
    writeFileSync(
      join(root, 'index', 'used-in.json'),
      JSON.stringify({
        version: 1,
        games: { demo: { sha: null, builtAt: '', assets: { asset: [{ file: 'game.ts', line: 1 }] } } },
      }),
    );
    clock = 18000;
    await load();
    await vi.waitFor(() => expect(mocks.cardFileGroups).toHaveBeenCalledTimes(5));
    await vi.waitFor(() => expect(now).toHaveBeenCalledTimes(7));
    expect(mocks.loads).toHaveBeenCalledTimes(2);
    expect(projection.assets[0]?.usedIn).toEqual([{ game: 'demo', file: 'game.ts', line: 1 }]);

    clock = 24000;
    await load();
    await vi.waitFor(() => expect(mocks.loads).toHaveBeenCalledTimes(3));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
