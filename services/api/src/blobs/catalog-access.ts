import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { INDEX_PATH } from '@ogm/asset-cards';
import { loadEnv } from '@ogm/config';
import type { BlobHash } from '@ogm/blob-store';

import { indexStamp } from '../catalog/card-index-cache.js';
import { readPublicCatalogThumbs } from '../catalog/style-collections.js';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });

// One small set per index file. It comes from the index's collections section alone, so a rewritten ~600 MB index
// is answered again within seconds instead of after a full parse (#2327).
let cached: { root: string; stamp: string; thumbs: Promise<ReadonlySet<string>> } | undefined;

const stampOf = async (root: string) =>
  indexStamp(
    await stat(join(root, INDEX_PATH)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }),
  );

/** Unknown hashes are denied; every lookup checks that the card index file is the one the set was read from. */
export async function isPublicCatalogThumbnail(hash: BlobHash, root = env.OGM_ASSETS_ROOT): Promise<boolean> {
  if (!root) return false;
  const stamp = await stampOf(root);
  let current = cached;
  if (current?.root !== root || current.stamp !== stamp) {
    const entry: NonNullable<typeof cached> = {
      root,
      stamp,
      thumbs: readPublicCatalogThumbs(root).then(async (thumbs) => {
        // The index was replaced while it was read: answer from this read, but read the new file next time.
        if (cached === entry && (await stampOf(root)) !== stamp) cached = undefined;
        return new Set(thumbs);
      }),
    };
    cached = current = entry;
    entry.thumbs.catch(() => {
      if (cached === entry) cached = undefined;
    });
  }
  return (await current.thumbs).has(hash);
}
