import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { expect, it } from 'vitest';

import { loadCatalog, searchCatalogPage } from '../src/index.js';
import { FIXTURE } from './helpers.js';

it('indexes uncarded pack files using the manifest rights without following symlinks', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-uncarded-'));
  try {
    const pack = join(root, 'packs', 'sample-music');
    const extracted = join(pack, 'v1', 'extracted');
    mkdirSync(extracted, { recursive: true });
    writeFileSync(join(extracted, 'castle theme.ogg'), 'audio');
    writeFileSync(join(extracted, 'license.txt'), 'not an asset');
    symlinkSync(join(extracted, 'castle theme.ogg'), join(extracted, 'alias.ogg'));
    writeFileSync(
      join(pack, 'pack.json'),
      JSON.stringify({
        versions: {
          v1: {
            source: { official: 'https://example.test/sample-music?token=not-a-secret#download' },
            usage_rights: {
              uses: ['in-game', 'style-reference'],
              audience: 'public',
              redistribution: 'in-build',
              attribution: 'Composer',
            },
          },
        },
      }),
    );
    writeFileSync(
      join(root, 'catalog.json'),
      JSON.stringify({
        packs: [
          { id: 'sample-music', title: 'Sample Music', vendor: 'Test', version: 'v1', category: null, card: null },
        ],
      }),
    );
    const index = await loadCatalog(root);
    const page = searchCatalogPage(index, { kind: 'music', use: 'in-game' }, 10);
    expect(page.assets).toHaveLength(1);
    expect(page.assets[0]).toMatchObject({
      title: 'castle theme',
      rights: { uses: ['in-game', 'style-reference'], attribution: 'Composer' },
    });
    expect(index.packs[0]!.counts.music).toBe(1);
    expect(index.packs[0]!.storeUrl).toBe('https://example.test/sample-music');
    expect(index.recovered.get(page.assets[0]!.id)?.sourcePath).toContain('castle theme.ogg');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('uses collection rights when a pack has a collection card but no asset cards', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-collection-only-'));
  try {
    const pack = join(root, 'packs', 'sample-music');
    const extracted = join(pack, 'v1', 'extracted');
    mkdirSync(extracted, { recursive: true });
    writeFileSync(join(extracted, 'theme.ogg'), 'audio');
    const collection = JSON.parse(
      readFileSync(join(FIXTURE, 'packs/kenney-mini-dungeon/collection.card.json'), 'utf8'),
    );
    collection.id = 't1:sample-music@v1';
    writeFileSync(join(pack, 'collection.card.json'), JSON.stringify(collection));
    writeFileSync(
      join(pack, 'pack.json'),
      JSON.stringify({
        versions: { v1: { usage_rights: { uses: ['style-reference'], audience: 'private', redistribution: 'none' } } },
      }),
    );
    writeFileSync(
      join(root, 'catalog.json'),
      JSON.stringify({
        packs: [
          {
            id: 'sample-music',
            title: 'Sample Music',
            version: 'v1',
            card: 'packs/sample-music/collection.card.json',
            asset_cards: 0,
          },
        ],
      }),
    );
    const index = await loadCatalog(root);
    expect(index.assets).toHaveLength(1);
    expect(index.assets[0]!.rights).toEqual(index.packs[0]!.rights);
    expect(index.assets[0]!.rights.uses).toContain('in-game');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('counts the supported file kinds in an uncarded pack', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-kinds-'));
  try {
    const pack = join(root, 'packs', 'demo');
    const extracted = join(pack, 'v1', 'extracted');
    const files = [
      'knight.png',
      'hero-spritesheet.png',
      'knight.glb',
      'animations/walk.glb',
      'maps/castle.png',
      'terrain-tile.png',
      'vfx/explosion.png',
      'music/theme.ogg',
      'sfx/crash.wav',
      'voice/hello.wav',
      'ui/icon.png',
    ];
    for (const file of files) {
      const path = join(extracted, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, 'fixture');
    }
    writeFileSync(
      join(pack, 'pack.json'),
      JSON.stringify({
        versions: { v1: { usage_rights: { uses: ['in-game'], audience: 'private', redistribution: 'in-build' } } },
      }),
    );
    writeFileSync(
      join(root, 'catalog.json'),
      JSON.stringify({ packs: [{ id: 'demo', title: 'Demo', version: 'v1', card: null }] }),
    );
    const index = await loadCatalog(root);
    expect(index.packs[0]!.counts).toEqual({
      sprite: 1,
      sheet: 1,
      model: 1,
      animation: 1,
      map: 1,
      tile: 1,
      effect: 1,
      music: 1,
      sfx: 1,
      voice: 1,
      'ui-kit': 1,
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('does not expose an original image as a thumbnail when its rights are reference-only', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-reference-image-'));
  try {
    const pack = join(root, 'packs', 'reference');
    const extracted = join(pack, 'v1', 'extracted');
    mkdirSync(extracted, { recursive: true });
    writeFileSync(join(extracted, 'image.png'), 'private image');
    writeFileSync(
      join(pack, 'pack.json'),
      JSON.stringify({
        versions: {
          v1: {
            usage_rights: {
              uses: ['style-reference'],
              audience: 'private',
              redistribution: 'none',
            },
          },
        },
      }),
    );
    writeFileSync(
      join(root, 'catalog.json'),
      JSON.stringify({ packs: [{ id: 'reference', version: 'v1', card: null }] }),
    );
    const index = await loadCatalog(root);
    expect(index.assets).toHaveLength(1);
    expect(index.assets[0]!.previews).not.toHaveProperty('thumb');
    expect(index.recovered.get(index.assets[0]!.id)?.previews).not.toHaveProperty('thumb');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
