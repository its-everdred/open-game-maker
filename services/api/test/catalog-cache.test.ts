import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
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

it('reports an unavailable catalogue when the configured library cannot be loaded', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-unavailable-'));
  try {
    const load = catalogCache(root);
    await expect(load()).resolves.toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('refreshes when an uncarded pack gains or loses a file', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-cache-files-'));
  try {
    const pack = join(root, 'packs', 'sample');
    const extracted = join(pack, 'v1', 'extracted');
    mkdirSync(extracted, { recursive: true });
    writeFileSync(
      join(pack, 'pack.json'),
      JSON.stringify({
        versions: {
          v1: {
            usage_rights: {
              uses: ['in-game'],
              audience: 'private',
              redistribution: 'none',
            },
          },
        },
      }),
    );
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ packs: [{ id: 'sample', version: 'v1', card: null }] }));
    let now = 0;
    const load = catalogCache(root, () => now);
    expect((await load())?.assets).toHaveLength(0);
    const file = join(extracted, 'new.png');
    writeFileSync(file, 'image');
    now = 6000;
    await load();
    await vi.waitFor(async () => expect((await load())?.assets).toHaveLength(1), { timeout: 20_000 });
    rmSync(file);
    now = 12000;
    await load();
    await vi.waitFor(async () => expect((await load())?.assets).toHaveLength(0), { timeout: 20_000 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);

it('keeps serving the last good index when a refresh reads a half-written catalog.json', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-keep-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon' }] }));
    let now = 0;
    const load = catalogCache(root, () => now);
    const good = await load();
    expect(good).toBeDefined();
    writeFileSync(join(root, 'catalog.json'), '{"packs": [');
    const future = new Date(Date.now() + 60_000);
    utimesSync(join(root, 'catalog.json'), future, future);
    now = 6000;
    expect(await load()).toBe(good);
    // Let the failed refresh settle, then the next request still gets the good index.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await load()).toBe(good);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

it('refreshes when a rendered phone option appears', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-phone-cache-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    writeFileSync(join(root, 'catalog.json'), JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon' }] }));
    const setDir = join(root, 'sets/realistic-3d-fantasy');
    const renderDir = join(root, 'review/pack-renders/dungeon');
    mkdirSync(setDir, { recursive: true });
    mkdirSync(renderDir, { recursive: true });
    writeFileSync(
      join(setDir, 'set.card.json'),
      JSON.stringify({
        packs: [
          {
            id: 'kenney-mini-dungeon',
            visual_option: 'review/pack-renders/dungeon/visual-option.json',
            preview: { phone: 'review/pack-renders/dungeon/phone.mp4' },
          },
        ],
      }),
    );
    let now = 0;
    const load = catalogCache(root, () => now);
    const initial = await load();
    const id = initial!.assets.find(
      (asset) => asset.cardType === 'collection' && asset.pack.id === 'kenney-mini-dungeon',
    )!.id;
    expect(initial!.assets.find((asset) => asset.id === id)?.previews.phone).toBeUndefined();
    writeFileSync(
      join(renderDir, 'visual-option.json'),
      JSON.stringify({ pack: 'kenney-mini-dungeon', hero_video_phone: 'phone.mp4' }),
    );
    writeFileSync(join(renderDir, 'phone.mp4'), 'video');
    now = 6000;
    await load();
    await vi.waitFor(
      async () =>
        expect((await load())?.assets.find((asset) => asset.id === id)?.previews.phone).toContain('/media/phone'),
      { timeout: 20_000, interval: 100 },
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
