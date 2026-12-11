import { cpSync, linkSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import { buildIndex, loadCatalog } from '@ogm/asset-cards';
import sharp from 'sharp';
import { expect, it } from 'vitest';

import { createApp } from '../src/app/app.js';
import { catalogRoutes, prefix } from '../src/catalog/routes.js';
import { prewarmThumbnails } from '../src/catalog/prewarm-thumbnails.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

async function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'catalog-tile-'));
  cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
    recursive: true,
  });
  writeFileSync(
    join(root, 'catalog.json'),
    JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon', title: 'Dungeon' }] }),
  );
  const index = await buildIndex(root);
  const card = index.cards.find((item) => item.id === 't1:kenney-mini-dungeon/character-orc@2.0')!;
  const image = join(root, card.previews!.thumb!);
  mkdirSync(dirname(image), { recursive: true });
  const makeImage = (background: string) =>
    sharp({ create: { width: 1200, height: 800, channels: 4, background } })
      .png()
      .toBuffer();
  writeFileSync(image, await makeImage('#ab1823'));
  const catalogue = await loadCatalog(root, index);
  const deps = makeDeps();
  installUsers(deps, [
    {
      kind: 'user',
      userId: 'tile',
      email: 'tile@example.test',
      displayName: 'Tile',
      platformRole: 'none',
      capability: 'creator',
    },
  ]);
  const app = createApp(deps);
  app.route(prefix, catalogRoutes({ assetsRoot: root, assets: async () => catalogue }));
  return { root, card, image, makeImage, catalogue, app, headers: asUser('tile') };
}

it('pages the in-game grid with the same ordering and a smaller private list payload', async () => {
  const f = await fixture();
  try {
    const full = await f.app.request('/api/catalog/assets?limit=1', { headers: f.headers });
    const fullText = await full.text();
    const fullPage = JSON.parse(fullText) as { assets: { id: string }[]; nextCursor: string };
    expect(fullPage.nextCursor).toBeTruthy();
    const first = await f.app.request('/api/catalog/assets?limit=1&view=tile', { headers: f.headers });
    const tileText = await first.text();
    const page = JSON.parse(tileText) as {
      assets: { id: string; previews: Record<string, string>; clips?: unknown }[];
      nextCursor: string;
    };
    expect(page.assets.map((asset) => asset.id)).toEqual(fullPage.assets.map((asset) => asset.id));
    expect(page.assets[0]).not.toHaveProperty('clips');
    expect(Buffer.byteLength(tileText)).toBeLessThan(Buffer.byteLength(fullText));
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
    const conditional = await f.app.request('/api/catalog/assets?limit=1&view=tile', {
      headers: { ...f.headers, 'if-none-match': first.headers.get('etag')! },
    });
    expect(conditional.status).toBe(304);
    const second = await f.app.request(
      `/api/catalog/assets?limit=1&view=tile&cursor=${encodeURIComponent(page.nextCursor)}`,
      { headers: f.headers },
    );
    const next = (await second.json()) as { assets: { id: string }[] };
    expect(next.assets[0]!.id).not.toBe(page.assets[0]!.id);
    expect((await f.app.request('/api/catalog/assets?limit=1&view=tile')).status).toBe(401);
    expect((await f.app.request('/api/catalog/assets?view=invalid', { headers: f.headers })).status).toBe(400);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('serves a rights-checked, content-addressed WebP and invalidates it when the original changes', async () => {
  const f = await fixture();
  try {
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    expect((await f.app.request(url)).status).toBe(401);
    const redirect = await f.app.request(url, { headers: f.headers });
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get('cache-control')).toContain('no-store');
    const location = redirect.headers.get('location')!;
    expect(location).toMatch(/\/tile-[a-f0-9]{64}$/);
    const image = await f.app.request(location, { headers: f.headers });
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(image.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(image.headers.get('vary')).toContain('Cookie');
    const bytes = Buffer.from(await image.arrayBuffer());
    expect(location.endsWith(createHash('sha256').update(bytes).digest('hex'))).toBe(true);
    expect(await sharp(bytes).metadata()).toMatchObject({ width: 256, height: 171, format: 'webp' });
    const cached = await f.app.request(location, {
      headers: { ...f.headers, 'if-none-match': image.headers.get('etag')! },
    });
    expect(cached.status).toBe(304);
    expect((await f.app.request(location, { headers: { 'if-none-match': image.headers.get('etag')! } })).status).toBe(
      401,
    );
    writeFileSync(f.image, await f.makeImage('#205f8a'));
    const changed = await f.app.request(url, { headers: f.headers });
    expect(changed.headers.get('location')).not.toBe(location);
    expect((await f.app.request(location, { headers: f.headers })).status).toBe(404);
    const recovered = f.catalogue.recovered.get(f.card.id)!;
    const alias = 'packs/kenney-mini-dungeon/2.0/extracted/preview.webp';
    mkdirSync(dirname(join(f.root, alias)), { recursive: true });
    linkSync(f.image, join(f.root, alias));
    recovered.rights.uses = ['style-reference'];
    recovered.sourcePath = alias;
    expect((await f.app.request(url, { headers: f.headers })).status).toBe(404);
    recovered.rights.uses = [];
    expect((await f.app.request(url, { headers: f.headers })).status).toBe(404);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('keeps thumbnails available without writing through a symlinked cache directory', async () => {
  const f = await fixture();
  try {
    const outside = join(f.root, 'outside');
    mkdirSync(outside);
    symlinkSync(outside, join(f.root, 'private'), 'dir');
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    const redirect = await f.app.request(url, { headers: f.headers });
    expect(redirect.status).toBe(302);
    const image = await f.app.request(redirect.headers.get('location')!, { headers: f.headers });
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(readdirSync(outside)).toEqual([]);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('prewarms available previews and reuses them on subsequent runs', async () => {
  const f = await fixture();
  try {
    const first = await prewarmThumbnails(f.root, f.catalogue);
    expect(first.processed).toBeGreaterThan(0);
    expect(first.distinct).toBeGreaterThan(0);
    expect(first.bytes).toBeGreaterThan(0);
    expect(first.failed).toBe(0);
    const files = readdirSync(join(f.root, 'private', 'catalogue-thumbnails')).sort();
    expect(await prewarmThumbnails(f.root, f.catalogue)).toEqual(first);
    expect(readdirSync(join(f.root, 'private', 'catalogue-thumbnails')).sort()).toEqual(files);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);
