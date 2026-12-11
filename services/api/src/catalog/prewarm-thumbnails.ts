import type { CatalogIndex } from '@ogm/asset-cards';

import { tileSource } from './media.js';
import { optimizedThumbnail } from './thumbnail-cache.js';

/** Precompute ordinary image previews; atlas rows are virtual and are generated when viewed. */
export async function prewarmThumbnails(root: string, catalogue: CatalogIndex) {
  let processed = 0;
  let failed = 0;
  let skipped = 0;
  let bytes = 0;
  const digests = new Set<string>();
  for (const asset of catalogue.assets) {
    if (!(asset.previews.thumb ?? asset.previews.specimen ?? asset.previews.diorama ?? asset.previews.sheet)) continue;
    try {
      const source = await tileSource(root, catalogue, asset.id);
      if (!source) {
        skipped++;
        continue;
      }
      const thumbnail = await optimizedThumbnail(root, source);
      if (!thumbnail.persisted) throw new Error('thumbnail cache unavailable');
      processed++;
      if (!digests.has(thumbnail.digest)) {
        digests.add(thumbnail.digest);
        bytes += thumbnail.bytes.length;
      }
    } catch {
      failed++;
    }
  }
  return { processed, distinct: digests.size, bytes, skipped, failed };
}
