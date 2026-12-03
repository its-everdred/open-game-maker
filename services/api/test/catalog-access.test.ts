import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';
import type { BlobHash } from '@ogm/blob-store';

import { isPublicCatalogThumbnail } from '../src/blobs/catalog-access.js';

const cards = vi.hoisted(() => ({ loadIndex: vi.fn() }));
vi.mock('@ogm/asset-cards', async (original) => ({
  ...(await original<typeof import('@ogm/asset-cards')>()),
  loadIndex: cards.loadIndex,
}));

const A = `sha256:${'a'.repeat(64)}` as BlobHash;
const B = `sha256:${'b'.repeat(64)}` as BlobHash;
const collection = (thumb: string, audience: string, visibility = 'library') => ({
  previews: { blob: { thumb } },
  visibility,
  resolved: { rights: { audience } },
});

/* The blob route asks this for every hash no other rule allows. Parsing the real index took over a minute under load and
 * every signed-in blob request 504ed, so one parse must serve all requests until the index file changes, and a change
 * (a rights edit rebuilds the index) must still take effect. */
it('parses the card index once per index file and follows a rebuilt index', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ogm-catalog-access-'));
  await mkdir(join(root, 'index'));
  await mkdir(join(root, 'packs', 'sample', 'cards'), { recursive: true });
  const sourceCard = join(root, 'packs', 'sample', 'cards', 'sample.card.json');
  await writeFile(sourceCard, '{}');
  const indexFile = join(root, 'index', 'cards.index.json');
  await writeFile(indexFile, '{"v":1}');
  cards.loadIndex.mockResolvedValue({
    collections: { open: collection(A, 'public'), paid: collection(B, 'family') },
  });

  const answers = await Promise.all([
    isPublicCatalogThumbnail(A, root),
    isPublicCatalogThumbnail(B, root),
    isPublicCatalogThumbnail(`sha256:${'0'.repeat(64)}` as BlobHash, root),
  ]);
  expect(answers).toEqual([true, false, false]);
  expect(await isPublicCatalogThumbnail(A, root)).toBe(true);
  expect(cards.loadIndex).toHaveBeenCalledTimes(1);

  cards.loadIndex.mockResolvedValue({ collections: { open: collection(A, 'public', 'private') } });
  await writeFile(indexFile, '{"v":2,"rebuilt":true}');
  expect(await isPublicCatalogThumbnail(A, root)).toBe(false);
  expect(cards.loadIndex).toHaveBeenCalledTimes(2);

  cards.loadIndex.mockResolvedValue({ collections: { open: collection(A, 'public') } });
  await writeFile(sourceCard, '{"changed":true}');
  expect(await isPublicCatalogThumbnail(A, root)).toBe(true);
  expect(cards.loadIndex).toHaveBeenCalledTimes(3);
});
