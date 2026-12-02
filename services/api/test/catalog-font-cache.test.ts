import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

const loadProjection = vi.hoisted(() => vi.fn());
vi.mock('@ogm/asset-cards', async (original) => ({
  ...(await original<typeof import('@ogm/asset-cards')>()),
  loadCatalog: loadProjection,
}));

import { catalogCache } from '../src/catalog/cache.js';

it('refreshes font metadata when an uncarded font changes in place', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-font-cache-'));
  try {
    const directory = join(root, 'packs', 'sample', 'v1', 'extracted');
    mkdirSync(directory, { recursive: true });
    const file = join(directory, 'font.ttf');
    writeFileSync(file, 'first');
    loadProjection.mockImplementation(async () => ({
      packs: [{ id: 'sample' }],
      uncardedRoots: ['packs/sample/v1/extracted'],
      assets: [{ title: readFileSync(file, 'utf8') }],
    }));
    let now = 0;
    const load = catalogCache(root, () => now);
    const first = await load();
    expect(first?.assets[0]?.title).toBe('first');
    now = 6000;
    await load();
    await vi.waitFor(async () => expect(await load()).not.toBe(first), { timeout: 20_000 });
    writeFileSync(file, 'second');
    const future = new Date(Date.now() + 60_000);
    utimesSync(file, future, future);
    now = 12000;
    await load();
    await vi.waitFor(async () => expect((await load())?.assets[0]?.title).toBe('second'), { timeout: 20_000 });
  } finally {
    loadProjection.mockReset();
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);
