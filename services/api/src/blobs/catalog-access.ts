import type { CardIndex } from '@ogm/asset-cards';
import { loadEnv } from '@ogm/config';
import type { BlobHash } from '@ogm/blob-store';

import { sharedCardIndex } from '../catalog/card-index-cache.js';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });
const publicThumbs = new WeakMap<CardIndex, ReadonlySet<string>>();

/** Unknown hashes are denied; every lookup checks card-index freshness. */
export async function isPublicCatalogThumbnail(hash: BlobHash, root = env.OGM_ASSETS_ROOT): Promise<boolean> {
  if (!root) return false;
  const index = await sharedCardIndex(root);
  let hashes = publicThumbs.get(index);
  if (!hashes) {
    const next = new Set<string>();
    for (const card of Object.values(index.collections)) {
      const imported = card as typeof card & { previews?: { blob?: { thumb?: string } }; visibility?: string };
      const thumb = imported.previews?.blob?.thumb;
      if (thumb && imported.visibility !== 'private' && card.resolved.rights.audience === 'public') next.add(thumb);
    }
    hashes = next;
    publicThumbs.set(index, hashes);
  }
  return hashes.has(hash);
}
