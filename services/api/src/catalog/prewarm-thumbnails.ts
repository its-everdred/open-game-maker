import type { CatalogIndex } from '@ogm/asset-cards';

import { tileSource } from './media.js';
import { optimizedThumbnail, thumbnailCacheInventory } from './thumbnail-cache.js';
import { privateTileRegistryInventory } from './private-tile-blocklist.js';

/** Precompute ordinary image previews; atlas rows are virtual and are generated when viewed. */
export async function prewarmThumbnails(
  root: string,
  catalogue: CatalogIndex,
  blocklistFile?: string,
  verify?: (digest: string) => Promise<boolean>,
) {
  let processed = 0;
  let failed = 0;
  let skipped = 0;
  let bytes = 0;
  let stopped = false;
  const digests = new Set<string>();
  for (const asset of catalogue.assets) {
    if (!(asset.previews.thumb ?? asset.previews.specimen ?? asset.previews.diorama ?? asset.previews.sheet)) continue;
    try {
      const source = await tileSource(root, catalogue, asset.id);
      if (!source) {
        skipped++;
        continue;
      }
      const pixel = asset.kind !== 'model';
      const thumbnail = await optimizedThumbnail(root, source.input, {
        pixel,
        restricted: source.restricted,
        blocklistFile,
        verify,
      });
      if (!thumbnail.persisted) {
        failed++;
        stopped = true;
        break;
      }
      processed++;
      if (!digests.has(thumbnail.digest)) {
        digests.add(thumbnail.digest);
        bytes += thumbnail.bytes.length;
      }
    } catch {
      failed++;
    }
  }
  return {
    processed,
    distinct: digests.size,
    bytes,
    skipped,
    failed,
    stopped,
    cache: await thumbnailCacheInventory(root),
    registry: await privateTileRegistryInventory(blocklistFile),
  };
}
