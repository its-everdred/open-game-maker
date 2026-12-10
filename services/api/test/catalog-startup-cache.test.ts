import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const loadProjection = vi.hoisted(() => vi.fn());
const indexes = vi.hoisted(() => new Map<string, object>());
const indexBuild = vi.hoisted(() => vi.fn());
vi.mock('../src/catalog/card-index-cache.js', async (original) => ({
  ...(await original<typeof import('../src/catalog/card-index-cache.js')>()),
  sharedCardIndex: async (root: string) => {
    await indexBuild(root);
    const info = statSync(join(root, 'index', 'cards.index.json'));
    const key = `${root}:${info.ino}:${info.ctimeMs}`;
    if (!indexes.has(key)) indexes.set(key, {});
    return indexes.get(key);
  },
  isSharedCardIndexCurrent: async (root: string, index: object, stamp: string) => {
    const info = statSync(join(root, 'index', 'cards.index.json'));
    return (
      indexes.get(`${root}:${info.ino}:${info.ctimeMs}`) === index &&
      `${info.ino}:${info.mtimeMs}:${info.ctimeMs}:${info.size}` === stamp
    );
  },
}));
vi.mock('@ogm/asset-cards', async (original) => ({
  ...(await original<typeof import('@ogm/asset-cards')>()),
  loadCatalog: loadProjection,
}));
import { catalogCache } from '../src/catalog/cache.js';
import { catalogueUsageCount } from '../src/catalog/usage.js';

it('does not build the same stable catalog again after startup', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-startup-'));
  try {
    mkdirSync(join(root, 'index'));
    writeFileSync(join(root, 'index', 'cards.index.json'), '{}');
    writeFileSync(join(root, 'catalog.json'), '{"packs":[]}');
    // Ensure these files predate the conservative startup stability window.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const result = { packs: [], uncardedRoots: [], assets: [] };
    loadProjection.mockImplementation(async (_root, _existing, loader) => {
      await loader(root);
      return result;
    });
    let clock = 0;
    let reads = 0;
    const load = catalogCache(root, () => {
      reads++;
      return clock;
    });
    await load();
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(3));
    expect(loadProjection).toHaveBeenCalledTimes(1);

    // A write while the first build is in flight must still force a recheck.
    loadProjection.mockClear();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    loadProjection.mockImplementationOnce(async (_root, _existing, loader) => {
      await loader(root);
      writeFileSync(join(root, 'catalog.json'), '{"packs":[],"changed":true}');
      return { packs: [], uncardedRoots: [], assets: [] };
    });
    clock = 0;
    const changed = catalogCache(root, () => clock);
    await changed();
    clock = 6000;
    await changed();
    await vi.waitFor(() => expect(loadProjection).toHaveBeenCalledTimes(2));

    loadProjection.mockClear();
    const cards = join(root, 'packs', 'sample', 'cards');
    mkdirSync(cards, { recursive: true });
    const card = join(cards, 'removed.card.json');
    writeFileSync(card, '{}');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    loadProjection.mockImplementationOnce(async (_root, _existing, loader) => {
      await loader(root);
      rmSync(card);
      return { packs: [], uncardedRoots: [], assets: [] };
    });
    clock = 0;
    const removed = catalogCache(root, () => clock);
    await removed();
    clock = 6000;
    await removed();
    await vi.waitFor(() => expect(loadProjection).toHaveBeenCalledTimes(2));

    loadProjection.mockClear();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    loadProjection.mockImplementationOnce(async (_root, _existing, loader) => {
      await loader(root);
      writeFileSync(card, '{}');
      rmSync(card);
      return { packs: [], uncardedRoots: [], assets: [] };
    });
    clock = 0;
    const transient = catalogCache(root, () => clock);
    await transient();
    clock = 6000;
    await transient();
    await vi.waitFor(() => expect(loadProjection).toHaveBeenCalledTimes(2));

    loadProjection.mockClear();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    loadProjection.mockImplementationOnce(async (_root, _existing, loader) => {
      await loader(root);
      const replacement = join(root, 'index', 'replacement.json');
      writeFileSync(replacement, '{}');
      renameSync(replacement, join(root, 'index', 'cards.index.json'));
      return { packs: [], uncardedRoots: [], assets: [] };
    });
    clock = 0;
    const replaced = catalogCache(root, () => clock);
    await replaced();
    clock = 6000;
    await replaced();
    await vi.waitFor(() => expect(loadProjection).toHaveBeenCalledTimes(2));
  } finally {
    loadProjection.mockReset();
    indexes.clear();
    indexBuild.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

it('reuses the first catalog when its index is rebuilt during loading', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-index-rebuild-'));
  try {
    writeFileSync(join(root, 'catalog.json'), '{"packs":[]}');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    indexBuild.mockImplementationOnce(() => {
      const usage = join(root, 'index', 'used-in.json');
      writeFileSync(usage, '{"version":1,"games":{"transient":{}}}');
      rmSync(usage);
      const temporary = join(root, 'index', 'replacement.json');
      writeFileSync(temporary, '{}');
      renameSync(temporary, join(root, 'index', 'cards.index.json'));
    });
    loadProjection.mockImplementation(async (_root, _existing, loader, usageLoader) => {
      await loader(root);
      expect(await usageLoader(root)).toEqual({ version: 1, games: {} });
      return { packs: [], uncardedRoots: [], assets: [] };
    });
    let clock = 0;
    let reads = 0;
    const load = catalogCache(root, () => {
      reads++;
      return clock;
    });
    await load();
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(3));
    expect(loadProjection).toHaveBeenCalledTimes(1);
  } finally {
    loadProjection.mockReset();
    indexes.clear();
    indexBuild.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

it('refreshes usage after a publish without building a second catalog', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-usage-refresh-'));
  try {
    mkdirSync(join(root, 'index'));
    writeFileSync(join(root, 'index', 'cards.index.json'), '{}');
    writeFileSync(join(root, 'catalog.json'), '{"packs":[]}');
    const path = join(root, 'index', 'used-in.json');
    writeFileSync(path, '{"version":1,"games":{}}');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const result = {
      packs: [],
      uncardedRoots: [],
      assets: [{ id: 'asset', usedIn: [], pack: { id: 'pack' }, rights: { uses: ['in-game'] } }],
      usedIn: new Map(),
    };
    loadProjection.mockImplementation(async (_root, _existing, loader) => {
      await loader(root);
      return result;
    });
    let clock = 0;
    const load = catalogCache(root, () => clock);
    const initial = await load();
    expect(catalogueUsageCount(initial!, new Set(['pack']), false)).toBe(0);
    writeFileSync(
      path,
      JSON.stringify({
        version: 1,
        games: { game: { sha: null, builtAt: 'today', assets: { asset: [{ file: 'game.ts', line: 3 }] } } },
      }),
    );
    clock = 6000;
    await load();
    await vi.waitFor(async () =>
      expect((await load())?.assets[0]?.usedIn).toEqual([{ game: 'game', file: 'game.ts', line: 3 }]),
    );
    expect(await load()).toBe(initial);
    expect(catalogueUsageCount(initial!, new Set(['pack']), false)).toBe(1);
    expect(loadProjection).toHaveBeenCalledTimes(1);
  } finally {
    loadProjection.mockReset();
    indexes.clear();
    indexBuild.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
