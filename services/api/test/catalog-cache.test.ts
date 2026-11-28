import { cpSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, it, vi } from 'vitest';

import { catalogCache } from '../src/catalog/cache.js';

it('refreshes the shared projection after a card changes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-cache-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon' }] }));
    let now = 0;
    const load = catalogCache(root, () => now);
    const initial = await load();
    expect(initial?.assets.find((asset) => asset.id.includes('character-orc'))?.title).toBe('Orc');
    const path = join(root, 'packs/kenney-mini-dungeon/cards/character-orc.card.json');
    const card = JSON.parse(readFileSync(path, 'utf8'));
    card.title = 'Changed Orc';
    writeFileSync(path, JSON.stringify(card));
    const future = new Date(Date.now() + 60_000);
    utimesSync(path, future, future);
    now = 6000;
    await load();
    await vi.waitFor(
      async () => {
        expect((await load())?.assets.find((asset) => asset.id === card.id)?.title).toBe('Changed Orc');
      },
      { timeout: 20_000, interval: 100 },
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
