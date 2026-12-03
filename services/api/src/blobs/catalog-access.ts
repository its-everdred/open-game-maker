import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { INDEX_PATH } from '@ogm/asset-cards';

import { sharedCardIndex } from '../catalog/card-index-cache.js';
import { loadEnv } from '@ogm/config';
import type { BlobHash } from '@ogm/blob-store';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });

/* Parsing the card index (384 MB on the NUC) took over a minute under load, and it ran on every blob request no other
 * rule allowed: a signed-in /blobs/sha256/<hex> answered 504 after Netlify's timeout (2026-12-03). The public thumb set
 * is kept per index file and rebuilt when the file changes (inode, size or mtime), so rights still follow the index;
 * concurrent requests share one load. */
const publicThumbs = new Map<string, { key: string; hashes: Promise<ReadonlySet<string>> }>();

async function indexKey(root: string): Promise<string | undefined> {
  try {
    const file = await stat(join(root, INDEX_PATH));
    return `${file.ino}:${file.size}:${file.mtimeMs}`;
  } catch {
    return undefined;
  }
}

async function loadPublicThumbs(root: string): Promise<ReadonlySet<string>> {
  const index = await sharedCardIndex(root);
  const hashes = new Set<string>();
  for (const card of Object.values(index.collections)) {
    const imported = card as typeof card & { previews?: { blob?: { thumb?: string } }; visibility?: string };
    const thumb = imported.previews?.blob?.thumb;
    if (thumb && imported.visibility !== 'private' && card.resolved.rights.audience === 'public') hashes.add(thumb);
  }
  return hashes;
}

/** Unknown hashes are denied. */
export async function isPublicCatalogThumbnail(hash: BlobHash, root = env.OGM_ASSETS_ROOT): Promise<boolean> {
  if (!root) return false;
  const key = await indexKey(root);
  let entry = publicThumbs.get(root);
  if (!entry || key === undefined || entry.key !== key) {
    const loaded = { key: key ?? '', hashes: loadPublicThumbs(root) };
    entry = loaded;
    // No index file yet: loadIndex builds and writes one, so read through until a file exists to key on.
    if (key !== undefined) publicThumbs.set(root, loaded);
    loaded.hashes.catch(() => {
      if (publicThumbs.get(root) === loaded) publicThumbs.delete(root);
    });
  }
  return (await entry.hashes).has(hash);
}
