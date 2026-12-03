import { loadIndex } from '@ogm/asset-cards';
import { loadEnv } from '@ogm/config';
import type { BlobHash } from '@ogm/blob-store';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });

/** Recheck the catalog's current rights each time; unknown hashes are denied. */
export async function isPublicCatalogThumbnail(hash: BlobHash, root = env.OGM_ASSETS_ROOT): Promise<boolean> {
  if (!root) return false;
  const index = await loadIndex(root);
  return Object.values(index.collections).some((card) => {
    const imported = card as typeof card & { previews?: { blob?: { thumb?: string } }; visibility?: string };
    return (
      imported.previews?.blob?.thumb === hash &&
      imported.visibility !== 'private' &&
      card.resolved.rights.audience === 'public'
    );
  });
}
