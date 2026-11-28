import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { loadIndex } from './build.js';
import { ATLAS_COLLECTION_ID } from './atlas.js';
import { buildCatalog, prepareCatalog, type CatalogIndex } from './catalog.js';
import { loadCatalogLinks } from './catalog-links.js';
import { recoverCatalogCards } from './catalog-recover.js';
import { indexUncardedPacks } from './catalog-uncarded.js';
import type { CardIndex } from './types.js';

const catalogueSchema = z.object({
  packs: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
      vendor: z.string().optional(),
      title: z.string().optional(),
      license: z.string().optional(),
      store_url: z.string().url().optional(),
      card: z.string().nullable().optional(),
      version: z.string().optional(),
      category: z.string().nullable().optional(),
      asset_cards: z.number().int().nonnegative().optional(),
    }),
  ),
});

/** Load both authoritative inputs; card-index freshness is handled by loadIndex. */
export async function loadCatalog(root: string, existingIndex?: CardIndex): Promise<CatalogIndex> {
  const [index, raw] = await Promise.all([
    existingIndex ?? loadIndex(root),
    readFile(join(root, 'catalog.json'), 'utf8'),
  ]);
  const parsed = catalogueSchema.parse(JSON.parse(raw));
  const result = buildCatalog(index, parsed.packs);
  const atlasCollection = index.collections[ATLAS_COLLECTION_ID];
  result.atlas = {
    root,
    cards: {
      ...index,
      cards: [],
      collections: atlasCollection ? { [ATLAS_COLLECTION_ID]: atlasCollection } : {},
      soundSets: [],
      errors: [],
    },
  };
  await recoverCatalogCards(root, index, result);
  await indexUncardedPacks(root, parsed.packs, result);
  await loadCatalogLinks(root, parsed.packs, result);
  prepareCatalog(result);
  return result;
}
