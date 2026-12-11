import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CARD_INDEX_VERSION } from '@ogm/asset-cards';
import { expect, it } from 'vitest';
import type { BlobHash } from '@ogm/blob-store';

import { isPublicCatalogThumbnail } from '../src/blobs/catalog-access.js';

const A = `sha256:${'a'.repeat(64)}` as BlobHash;
const B = `sha256:${'b'.repeat(64)}` as BlobHash;
const C = `sha256:${'c'.repeat(64)}` as BlobHash;
const collection = (id: string, thumb: string, audience: string, visibility = 'library') => ({
  id,
  previews: { thumb: 'icon.png', blob: { thumb } },
  visibility,
  resolved: { rights: { audience } },
});

/* The card section stands in for the real ~600 MB of cards: it is not even valid JSON, so the old full-index parse
 * could never answer from it. The collections section, written before the cards, holds every catalogue thumbnail. */
const indexWith = (collections: Record<string, unknown>) =>
  `{"version":${CARD_INDEX_VERSION},"collections":${JSON.stringify(collections)},"cards":[{"not json`;

/* The blob routes ask this for every hash no other rule allows. Parsing the whole card index left every thumb 504ing
 * for about 3 minutes after each index rewrite (#2327), so the answer comes from the collections section alone, is
 * shared by concurrent requests, and still follows a rewritten index (a rights edit rebuilds it). */
it('answers from the collections section and follows a rewritten index', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ogm-catalog-access-'));
  try {
    await mkdir(join(root, 'index'));
    const indexFile = join(root, 'index', 'cards.index.json');
    await writeFile(
      indexFile,
      indexWith({
        open: collection('t1:open@1', A, 'public'),
        paid: collection('t1:paid@1', B, 'family'),
        hidden: collection('t1:hidden@1', C, 'public', 'private'),
      }),
    );

    const answers = await Promise.all([
      isPublicCatalogThumbnail(A, root),
      isPublicCatalogThumbnail(B, root),
      isPublicCatalogThumbnail(C, root),
      isPublicCatalogThumbnail(`sha256:${'0'.repeat(64)}` as BlobHash, root),
    ]);
    expect(answers).toEqual([true, false, false, false]);

    await writeFile(indexFile, indexWith({ open: collection('t1:open@1', A, 'public', 'private') }));
    expect(await isPublicCatalogThumbnail(A, root)).toBe(false);

    await writeFile(indexFile, indexWith({ open: collection('t1:open@1', A, 'public') }));
    expect(await isPublicCatalogThumbnail(A, root)).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 30_000);
