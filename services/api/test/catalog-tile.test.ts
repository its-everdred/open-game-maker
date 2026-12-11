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
import { optimizedThumbnail } from '../src/catalog/thumbnail-cache.js';
import { initializePrivateTileRegistry } from '../src/catalog/private-tile-blocklist.js';
import { createBlocklistLoader } from '../../commit/src/boundary/blocklist.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

async function fixture(withBlocklist = false, denyVerification = false) {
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
  const blocklistFile = withBlocklist ? join(root, 'active-blocklist.txt') : undefined;
  if (blocklistFile) {
    writeFileSync(blocklistFile, '');
    await initializePrivateTileRegistry(blocklistFile);
  }
  const loader = blocklistFile ? createBlocklistLoader(blocklistFile, undefined, { requireRegistry: true }) : undefined;
  const verifyTile = loader
    ? async (digest: string) => !denyVerification && (await loader.registered?.())?.has(digest) === true
    : undefined;
  app.route(prefix, catalogRoutes({ assetsRoot: root, assets: async () => catalogue, blocklistFile, verifyTile }));
  return { root, card, image, makeImage, catalogue, app, blocklistFile, headers: asUser('tile') };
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
    const image = await f.app.request(url, { headers: f.headers });
    expect(image.status).toBe(200);
    const location = image.headers.get('content-location')!;
    expect(location).toMatch(/\/tile-[a-f0-9]{64}$/);
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(image.headers.get('cache-control')).toBe('private, max-age=0, must-revalidate, immutable');
    expect(image.headers.get('vary')).toContain('Cookie');
    expect(image.headers.get('vary')).toContain('Authorization');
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
    expect(changed.headers.get('content-location')).not.toBe(location);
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
    expect(
      (await f.app.request(location, { headers: { ...f.headers, 'if-none-match': image.headers.get('etag')! } }))
        .status,
    ).toBe(404);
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
    const image = await f.app.request(url, { headers: f.headers });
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
    const files = readdirSync(join(f.root, 'private', 'catalogue-thumbnails', 'ordinary')).sort();
    expect(await prewarmThumbnails(f.root, f.catalogue)).toEqual(first);
    expect(readdirSync(join(f.root, 'private', 'catalogue-thumbnails', 'ordinary')).sort()).toEqual(files);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('registers restricted tile hashes before making derivatives available', async () => {
  const f = await fixture(true);
  try {
    await expect(initializePrivateTileRegistry(f.blocklistFile!)).rejects.toThrow('already exists or needs recovery');
    f.catalogue.recovered.get(f.card.id)!.rights.redistribution = 'none';
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    const image = await f.app.request(url, { headers: f.headers });
    const location = image.headers.get('content-location')!;
    const digest = location.slice(location.lastIndexOf('-') + 1);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(readdirSync(`${f.blocklistFile}.catalogue.d`)).toContain(digest);
    const generated = join(f.root, 'private', 'catalogue-thumbnails', 'restricted', `${digest}.webp`);
    expect(readdirSync(dirname(generated))).toContain(`${digest}.webp`);
    const loader = createBlocklistLoader(f.blocklistFile!, undefined, { requireRegistry: true });
    expect((await loader.load())?.has(digest)).toBe(true);
    expect((await f.app.request(location, { headers: f.headers })).status).toBe(200);
    rmSync(generated);
    expect((await loader.load())?.has(digest)).toBe(true);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('falls back to the original preview when restricted tile registration is unavailable', async () => {
  const f = await fixture();
  try {
    f.catalogue.recovered.get(f.card.id)!.rights.redistribution = 'none';
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    const response = await f.app.request(url, { headers: f.headers });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(url.replace('/tile', '/thumb'));
    expect((await f.app.request(response.headers.get('location')!, { headers: f.headers })).status).toBe(200);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('preserves a pixel-art palette when producing a tile', async () => {
  const f = await fixture();
  try {
    const pixels = Buffer.alloc(16 * 16 * 4);
    for (let i = 0; i < 16 * 16; i++) {
      pixels[i * 4] = i % 2 ? 255 : 0;
      pixels[i * 4 + 1] = i % 2 ? 0 : 255;
      pixels[i * 4 + 3] = 255;
    }
    writeFileSync(
      f.image,
      await sharp(pixels, { raw: { width: 16, height: 16, channels: 4 } })
        .png()
        .toBuffer(),
    );
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile?pixel=1`;
    const image = await f.app.request(url, { headers: f.headers });
    expect(image.status).toBe(200);
    const decoded = await sharp(Buffer.from(await image.arrayBuffer()))
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(decoded).toEqual(pixels);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('keeps animated preview frames and timing in the WebP tile', async () => {
  const f = await fixture();
  try {
    const pixels = Buffer.alloc(16 * 32 * 4);
    for (let i = 0; i < 16 * 32; i++) {
      pixels[i * 4 + (i < 16 * 16 ? 0 : 1)] = 255;
      pixels[i * 4 + 3] = 255;
    }
    const gif = await sharp(pixels, { raw: { width: 16, height: 32, channels: 4, pageHeight: 16 } })
      .gif({ delay: [100, 200], loop: 0 })
      .toBuffer();
    expect((await sharp(gif, { animated: true }).metadata()).pages).toBe(2);
    writeFileSync(f.image, gif);
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile?pixel=1`;
    const image = await f.app.request(url, { headers: f.headers });
    expect(image.status).toBe(200);
    expect(await sharp(Buffer.from(await image.arrayBuffer()), { animated: true }).metadata()).toMatchObject({
      format: 'webp',
      pages: 2,
      delay: [100, 200],
      loop: 0,
    });
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('does not decode a virtual atlas source again after its thumbnail is cached', async () => {
  const f = await fixture();
  try {
    let reads = 0;
    const source = {
      identity: 'atlas-row-and-file-generation',
      async load() {
        reads++;
        return f.makeImage('#ab1823');
      },
    };
    const first = await optimizedThumbnail(f.root, source, { pixel: true });
    expect(await optimizedThumbnail(f.root, source, { pixel: true })).toEqual(first);
    expect(reads).toBe(1);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('registers restricted bytes even when an ordinary request for the same source is in flight', async () => {
  const f = await fixture(true);
  try {
    const outside = join(f.root, 'outside');
    mkdirSync(outside);
    symlinkSync(outside, join(f.root, 'private'), 'dir');
    const [ordinary, restricted] = await Promise.all([
      optimizedThumbnail(f.root, f.image, { blocklistFile: f.blocklistFile }),
      optimizedThumbnail(f.root, f.image, {
        restricted: true,
        blocklistFile: f.blocklistFile,
        verify: async (digest) =>
          (await createBlocklistLoader(f.blocklistFile!, undefined, { requireRegistry: true }).registered?.())?.has(
            digest,
          ) === true,
      }),
    ]);
    expect(restricted.digest).toBe(ordinary.digest);
    expect(readdirSync(`${f.blocklistFile}.catalogue.d`)).toContain(restricted.digest);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('does not expose restricted derivatives when the commit service cannot confirm the hash', async () => {
  const f = await fixture(true, true);
  try {
    f.catalogue.recovered.get(f.card.id)!.rights.redistribution = 'none';
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    const response = await f.app.request(url, { headers: f.headers });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(url.replace('/tile', '/thumb'));
    expect(readdirSync(join(f.root, 'private', 'catalogue-thumbnails', 'restricted'))).toEqual([]);
    expect((await f.app.request(`${url}-${'0'.repeat(64)}`, { headers: f.headers })).status).toBe(404);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('does not recreate a missing required registry after a restricted tile was served', async () => {
  const f = await fixture(true);
  try {
    f.catalogue.recovered.get(f.card.id)!.rights.redistribution = 'none';
    const url = `/api/catalog/assets/${encodeURIComponent(f.card.id)}/media/tile`;
    expect((await f.app.request(url, { headers: f.headers })).status).toBe(200);
    rmSync(`${f.blocklistFile}.catalogue.d`, { recursive: true });
    const response = await f.app.request(url, { headers: f.headers });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(url.replace('/tile', '/thumb'));
    expect(await createBlocklistLoader(f.blocklistFile!, undefined, { requireRegistry: true }).load()).toBeNull();
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);

it('requests pixel-safe tiles for UI art as well as sprites', async () => {
  const f = await fixture();
  try {
    const asset = f.catalogue.assets.find((item) => item.id === f.card.id)!;
    asset.kind = 'ui-kit';
    const response = await f.app.request('/api/catalog/assets?view=tile&q=orc', { headers: f.headers });
    const page = (await response.json()) as { assets: { id: string; previews: { thumb?: string } }[] };
    expect(page.assets.find((item) => item.id === asset.id)?.previews.thumb).toContain('?pixel=1');
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
}, 30_000);
