import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loads: vi.fn(), cardFileGroups: vi.fn(), index: {} }));

vi.mock('@ogm/asset-cards', async (importOriginal) => {
  const original = await importOriginal<typeof import('@ogm/asset-cards')>();
  return {
    ...original,
    cardFileGroups: mocks.cardFileGroups,
    loadCatalog: mocks.loads,
  };
});
vi.mock('../src/catalog/card-index-cache.js', () => ({ sharedCardIndex: async () => mocks.index }));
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
    const projection = { packs: [], assets: [], uncardedRoots: [] };
    mocks.loads.mockImplementation(async (_root, _index, loadIndex) => {
      await loadIndex(root);
      if (mocks.loads.mock.calls.length === 2) writeFileSync(catalog, 'changed during rebuild');
      return projection;
    });
    let clock = 0;
    const load = catalogCache(root, () => clock);
    await load();
    expect(mocks.loads).toHaveBeenCalledTimes(1);

    writeFileSync(catalog, 'first change');
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(mocks.loads).toHaveBeenCalledTimes(2));
    // Allow the background fingerprint to finish before advancing the clock.
    await new Promise((resolve) => setTimeout(resolve, 100));

    writeFileSync(catalog, 'changed again during intake');
    clock = 12000;
    await load();
    await vi.waitFor(() => expect(mocks.cardFileGroups).toHaveBeenCalledTimes(4));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(mocks.loads).toHaveBeenCalledTimes(2);

    clock = 18000;
    await load();
    await vi.waitFor(() => expect(mocks.loads).toHaveBeenCalledTimes(3));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
