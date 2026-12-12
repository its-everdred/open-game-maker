import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { WorkerOptions } from 'node:worker_threads';
import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ stats: [] as string[], scans: [] as string[][], load: vi.fn() }));
vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof import('node:fs/promises')>();
  return {
    ...actual,
    stat: async (path: string) => {
      mocks.stats.push(String(path));
      return actual.stat(path);
    },
  };
});
vi.mock('node:worker_threads', async (original) => {
  const actual = await original<typeof import('node:worker_threads')>();
  return {
    ...actual,
    Worker: class extends actual.Worker {
      constructor(filename: string | URL, options?: WorkerOptions) {
        if (options?.workerData?.kind === 'catalog-metadata') mocks.scans.push(options.workerData.files);
        super(filename, options);
      }
    },
  };
});
vi.mock('@ogm/asset-cards', async (original) => {
  const actual = await original<typeof import('@ogm/asset-cards')>();
  return { ...actual, loadIndex: mocks.load };
});

import { sharedCardIndex } from '../src/catalog/card-index-cache.js';

it('combines post-load card checks, keeps cache hits cheap, and rejects a raced load', async () => {
  const root = mkdtempSync(join(tmpdir(), 'shared-card-scan-'));
  try {
    const card = join(root, 'packs', 'sample', 'cards', 'item.card.json');
    mkdirSync(join(root, 'packs', 'sample', 'cards'), { recursive: true });
    mkdirSync(join(root, 'index'));
    writeFileSync(card, '{"version":1}');
    writeFileSync(join(root, 'index', 'cards.index.json'), '{}');
    mocks.stats.length = 0;
    mocks.scans.length = 0;
    mocks.load.mockReset().mockResolvedValue({ cards: [], collections: {}, soundSets: [], errors: [] });

    await sharedCardIndex(root);
    expect(mocks.scans.filter((files) => files.includes(card))).toHaveLength(3);
    expect(mocks.stats.filter((path) => path === card)).toHaveLength(0);

    mocks.scans.length = 0;
    await sharedCardIndex(root);
    expect(mocks.scans.filter((files) => files.includes(card))).toHaveLength(1);
    expect(mocks.load).toHaveBeenCalledOnce();

    writeFileSync(card, '{"version":22}');
    mocks.load.mockImplementationOnce(async () => {
      writeFileSync(card, '{"version":333}');
      return { cards: [], collections: {}, soundSets: [], errors: [] };
    });
    await sharedCardIndex(root);
    await sharedCardIndex(root);
    expect(mocks.load).toHaveBeenCalledTimes(3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
