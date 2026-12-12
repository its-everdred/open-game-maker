import { existsSync } from 'node:fs';

import { ATLAS_COLLECTION_ID, ATLAS_PACK, atlasDatabasePath, isAtlasSpriteId, searchAtlasPage } from './atlas.js';
import { atlasRow } from './catalog-ids.js';
import { catalogTaxonomy } from './catalog-taxonomy.js';
import { atlasTaxonomy, taxonomyPackSets } from './catalog-taxonomy-data.js';
import type { CatalogIndex } from './catalog.js';
import { catalogAssetVisible } from './catalog-state.js';
import { taxonomyTreeBuilder, type TaxonomyFilter } from './taxonomy.js';

export type CatalogTaxonomyOptions = Omit<TaxonomyFilter, 'allowedIds'> & {
  allowedIds?: readonly string[];
  allowedPacks?: readonly string[];
  excludedIds?: readonly string[];
};

/** Count individual catalogue assets, including the separately stored lazy atlas, without loading its rows. */
export async function catalogTaxonomyTree(index: CatalogIndex, options: CatalogTaxonomyOptions = {}) {
  const { allowedIds, allowedPacks, excludedIds, ...filters } = options;
  const allowed = allowedIds !== undefined || allowedPacks !== undefined;
  const ids = new Set(allowedIds ?? []);
  const packs = new Set(allowedPacks ?? []);
  const excluded = new Set(excludedIds ?? []);
  const packSets = taxonomyPackSets();
  const builder = taxonomyTreeBuilder(filters);
  if (allowed && !ids.size && !packs.size) return builder.result();
  const atlas = index.atlas;
  const collection = atlas?.cards.collections[ATLAS_COLLECTION_ID];
  const pack = index.packs.find((entry) => entry.id === ATLAS_PACK);
  for (let offset = 0; offset < index.assets.length; offset++) {
    if (offset % 512 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    const asset = index.assets[offset]!;
    if (asset.cardType === 'collection' || !catalogAssetVisible(asset)) continue;
    if (atlas && collection && pack && isAtlasSpriteId(asset.id)) continue;
    if (excluded.has(asset.id) || (allowed && !ids.has(asset.id) && !packs.has(asset.pack.id))) continue;
    if (filters.license && filters.license !== asset.license) continue;
    builder.add(catalogTaxonomy(asset, packSets));
  }
  if (atlas && collection && pack) {
    const assignment = atlasTaxonomy(collection, packSets);
    const allowedRows = !allowed || packs.has(ATLAS_PACK) ? undefined : [...ids].map(atlasRow).filter(isNumber);
    const excludedRows = [...excluded].map(atlasRow).filter(isNumber);
    const matches =
      (!filters.view || assignment.views.includes(filters.view)) &&
      (!filters.camera || assignment.cameras.includes(filters.camera)) &&
      (!filters.license || assignment.license === filters.license);
    if (matches && (allowedRows === undefined || allowedRows.length)) {
      if (!existsSync(atlasDatabasePath(atlas.root))) throw new Error('atlas taxonomy is unavailable');
      const { total } = searchAtlasPage(atlas.root, atlas.cards, {}, -1, 1, true, true, allowedRows, excludedRows);
      if (total) builder.add(assignment, total);
    }
  }
  return builder.result();
}

function isNumber(value: number | undefined): value is number {
  return value !== undefined;
}
