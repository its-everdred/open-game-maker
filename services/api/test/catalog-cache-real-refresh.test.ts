import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';

const loads = vi.hoisted(() => vi.fn());
vi.mock('@ogm/asset-cards', async (original) => {
  const actual = await original<typeof import('@ogm/asset-cards')>();
  return {
    ...actual,
    loadCatalog: (...args: Parameters<typeof actual.loadCatalog>) => {
      loads();
      return actual.loadCatalog(...args);
    },
  };
});

import { catalogCache } from '../src/catalog/cache.js';

it('reuses the real catalog after a card edit rebuilds the shared index', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-real-card-refresh-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon' }] }));
    // The startup stability window uses real filesystem timestamps.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    let clock = 0;
    let reads = 0;
    const load = catalogCache(root, () => {
      reads++;
      return clock;
    });
    await load();
    expect(loads).toHaveBeenCalledTimes(1);
    // Let the startup stability check settle before editing the card.
    clock = 6000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(3), { timeout: 30000 });
    loads.mockClear();
    const path = join(root, 'packs/kenney-mini-dungeon/cards/character-orc.card.json');
    const card = JSON.parse(readFileSync(path, 'utf8')) as { title: string };
    card.title = 'Changed Orc';
    writeFileSync(path, JSON.stringify(card));
    clock = 12000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(5), { timeout: 30000 });
    expect(loads).toHaveBeenCalledTimes(1);
    clock = 18000;
    await load();
    await vi.waitFor(() => expect(reads).toBeGreaterThanOrEqual(7), { timeout: 30000 });
    expect(loads).toHaveBeenCalledTimes(1);
    expect((await load())?.assets.find((asset) => asset.title === 'Changed Orc')).toBeDefined();
  } finally {
    loads.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 90000);
