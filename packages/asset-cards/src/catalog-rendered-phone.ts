import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';

import type { CatalogIndex } from './catalog.js';

/** Register the portrait render only when its pack and source option agree. */
export async function registerRenderedPhones(root: string, catalogue: CatalogIndex): Promise<void> {
  let base: string;
  try {
    base = await realpath(root);
  } catch {
    return;
  }
  for (const set of ['realistic-3d-fantasy', 'stylized-nature']) {
    try {
      const path = join(base, 'sets', set, 'set.card.json');
      if ((await realpath(path)) !== path) continue;
      const data = JSON.parse(await readFile(path, 'utf8')) as { packs?: unknown };
      if (!Array.isArray(data.packs)) continue;
      for (const row of data.packs) {
        try {
          if (!row || typeof row !== 'object') continue;
          const { id, visual_option: optionPath, preview } = row as Record<string, unknown>;
          if (typeof id !== 'string' || typeof optionPath !== 'string' || !preview || typeof preview !== 'object')
            continue;
          const match = /^review\/pack-renders\/([a-z0-9-]+)\/visual-option\.json$/.exec(optionPath);
          const phone = (preview as Record<string, unknown>).phone;
          if (
            !match ||
            typeof phone !== 'string' ||
            !phone.startsWith(`review/pack-renders/${match[1]}/`) ||
            !/^[a-z0-9/._-]+\.mp4$/.test(phone) ||
            phone.split('/').includes('..')
          )
            continue;
          const optionFile = join(base, optionPath);
          const mediaFile = join(base, phone);
          if ((await realpath(optionFile)) !== optionFile || (await realpath(mediaFile)) !== mediaFile) continue;
          const option = JSON.parse(await readFile(optionFile, 'utf8')) as {
            pack?: unknown;
            hero_video_phone?: unknown;
          };
          if (option.pack !== id || `review/pack-renders/${match[1]}/${option.hero_video_phone}` !== phone) continue;
          const asset = catalogue.assets.find((item) => item.cardType === 'collection' && item.pack.id === id);
          const recovered = asset && catalogue.recovered.get(asset.id);
          if (!asset || !recovered?.rights.uses.length) continue;
          recovered.previews.phone = phone;
          asset.previews.phone = `/api/catalog/assets/${encodeURIComponent(asset.id)}/media/phone`;
        } catch {
          // One missing or malformed option must not hide the other packs.
        }
      }
    } catch {
      // Missing or malformed local data has no portrait preview.
    }
  }
}
