import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CatalogAsset, CatalogIndex } from '@ogm/asset-cards';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app/app.js';
import { catalogAssetRoutes } from '../src/catalog/assets.js';
import { generateWaveform, waveformCache, WAVEFORM_BUCKETS } from '../src/catalog/waveforms.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

const fixture = fileURLToPath(new URL('./fixtures/waveform-sample.wav', import.meta.url));
const available = ['ffmpeg', 'ffprobe'].every((name) => {
  try {
    execFileSync(name, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
});

it.skipIf(!available)('generates bounded peaks from the known WAV (requires ffmpeg and ffprobe)', async () => {
  const peaks = await generateWaveform(fixture);
  expect(peaks).toHaveLength(WAVEFORM_BUCKETS);
  expect(peaks.every((value) => value >= 0 && value <= 1)).toBe(true);
  expect(peaks[25]).toBeGreaterThan(0.1);
  expect(peaks[175]!).toBeGreaterThan(peaks[25]! * 3);
});

async function library() {
  const root = await mkdtemp(join(tmpdir(), 'catalog-waveform-'));
  const path = join(root, 'packs', 'sample', '1', 'extracted', 'sound.wav');
  await mkdir(join(root, 'packs', 'sample', '1', 'extracted'), { recursive: true });
  await copyFile(fixture, path);
  const asset = {
    id: 't1:sample/sound@1',
    title: 'Sound',
    kind: 'sfx',
    pack: { id: 'sample', title: 'Sample', vendor: 'Sample' },
    rights: { uses: ['in-game'] },
    tags: [],
    usedIn: [],
    license: 'CC0',
    aiGenerated: false,
    style: null,
    clips: [],
    previews: { source: '/api/catalog/assets/t1%3Asample%2Fsound%401/media/source' },
  } as CatalogAsset;
  const catalog = {
    assets: [asset],
    packs: [],
    generation: 'test',
    recovered: new Map([
      [
        asset.id,
        {
          rights: { uses: ['in-game'] },
          sourcePath: 'packs/sample/1/extracted/sound.wav',
          previews: {},
        },
      ],
    ]),
  } as unknown as CatalogIndex;
  return { root, path, asset, catalog };
}

it('shares decoding, persists it across cache instances, and invalidates changed files', async () => {
  const { root, path, asset, catalog } = await library();
  try {
    const generate = vi.fn(async () => Array(WAVEFORM_BUCKETS).fill(0.4) as number[]);
    const cache = waveformCache(root, generate);
    const [first, second] = await Promise.all([cache.get(asset, catalog), cache.get(asset, catalog)]);
    expect(first).toEqual(second);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await waveformCache(root, generate).peek(asset, catalog)).toEqual(first);
    await writeFile(path, 'replacement');
    expect(await cache.peek(asset, catalog)).toBeUndefined();
    await cache.get(asset, catalog);
    expect(generate).toHaveBeenCalledTimes(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('caches a flat fallback for failed files and refuses inaccessible source media', async () => {
  const { root, asset, catalog } = await library();
  try {
    const generate = vi.fn(async () => {
      throw new Error('unreadable');
    });
    const cache = waveformCache(root, generate);
    expect(await cache.get(asset, catalog)).toEqual([]);
    expect(await cache.get(asset, catalog)).toEqual([]);
    expect(generate).toHaveBeenCalledTimes(1);
    catalog.recovered.get(asset.id)!.rights.uses = [];
    expect(await cache.get(asset, catalog)).toEqual([]);
    expect(await cache.peek(asset, catalog)).toBeUndefined();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('requires a user and serves cached peaks on the catalogue item', async () => {
  const { root, asset, catalog } = await library();
  try {
    const deps = makeDeps();
    installUsers(deps, [
      {
        kind: 'user',
        userId: 'wave',
        email: 'wave@example.test',
        displayName: 'Wave',
        platformRole: 'none',
        capability: 'creator',
      },
    ]);
    const cache = waveformCache(root, async () => Array(WAVEFORM_BUCKETS).fill(0.5));
    const app = createApp(deps);
    app.route(
      '/api/catalog',
      catalogAssetRoutes(async () => catalog, cache),
    );
    const item = `/api/catalog/assets/${encodeURIComponent(asset.id)}`;
    expect((await app.request(`${item}/waveform`)).status).toBe(401);
    const request = { headers: asUser('wave') };
    expect(await (await app.request(item, request)).json()).toMatchObject({ waveform: { url: `${item}/waveform` } });
    expect(await (await app.request(`${item}/waveform`, request)).json()).toEqual({
      peaks: Array(WAVEFORM_BUCKETS).fill(0.5),
    });
    expect(await (await app.request(item, request)).json()).toMatchObject({
      waveform: { peaks: Array(WAVEFORM_BUCKETS).fill(0.5) },
    });
    expect(await (await app.request('/api/catalog/assets?kind=sfx', request)).json()).toMatchObject({
      assets: [{ id: asset.id, waveform: { peaks: Array(WAVEFORM_BUCKETS).fill(0.5) } }],
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('returns a flat fallback for files over the decoding size limit', async () => {
  const { root, path } = await library();
  try {
    await truncate(path, 129 * 1024 * 1024);
    expect(await generateWaveform(path)).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('returns promptly while a slow waveform is generated and serves the completed result', async () => {
  const { root, asset, catalog } = await library();
  try {
    let finish!: (peaks: number[]) => void;
    const cache = waveformCache(
      root,
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const deps = makeDeps();
    installUsers(deps, [
      {
        kind: 'user',
        userId: 'wave',
        email: 'wave@example.test',
        displayName: 'Wave',
        platformRole: 'none',
        capability: 'creator',
      },
    ]);
    const app = createApp(deps);
    app.route(
      '/api/catalog',
      catalogAssetRoutes(async () => catalog, cache),
    );
    const url = `/api/catalog/assets/${encodeURIComponent(asset.id)}/waveform`;
    const pending = await app.request(url, { headers: asUser('wave') });
    expect(pending.status).toBe(202);
    expect(await pending.json()).toEqual({ pending: true });
    finish(Array(WAVEFORM_BUCKETS).fill(0.6));
    const complete = await app.request(url, { headers: asUser('wave') });
    expect(await complete.json()).toEqual({ peaks: Array(WAVEFORM_BUCKETS).fill(0.6) });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
