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
  dislikedIds?: readonly string[];
  all?: boolean;
  state?: 'allowed' | 'not-yet' | 'disliked';
};

/** Count individual catalogue assets, including the separately stored lazy atlas, without loading its rows. */
export async function catalogTaxonomyTree(index: CatalogIndex, options: CatalogTaxonomyOptions = {}) {
  const { allowedIds, allowedPacks, excludedIds, dislikedIds, all, state, ...filters } = options;
  const scoped = !all && (allowedIds !== undefined || allowedPacks !== undefined);
  const ids = new Set(allowedIds ?? []);
  const packs = new Set(allowedPacks ?? []);
  const excluded = new Set(excludedIds ?? []);
  const disliked = new Set(dislikedIds ?? []);
  const isAllowed = (id: string, pack: string) => !excluded.has(id) && (ids.has(id) || packs.has(pack));
  const isDisliked = (id: string, pack: string) => !isAllowed(id, pack) && disliked.has(id);
  const packSets = taxonomyPackSets();
  const builder = taxonomyTreeBuilder(filters);
  if (scoped && !ids.size && !packs.size) return builder.result();
  if (scoped && state && state !== 'allowed') return builder.result();
  const atlas = index.atlas;
  const collection = atlas?.cards.collections[ATLAS_COLLECTION_ID];
  const pack = index.packs.find((entry) => entry.id === ATLAS_PACK);
  for (let offset = 0; offset < index.assets.length; offset++) {
    if (offset % 512 === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    const asset = index.assets[offset]!;
    if (asset.cardType === 'collection' || !catalogAssetVisible(asset)) continue;
    if (atlas && collection && pack && isAtlasSpriteId(asset.id)) continue;
    const assetAllowed = isAllowed(asset.id, asset.pack.id);
    const assetDisliked = isDisliked(asset.id, asset.pack.id);
    if (
      (scoped && !assetAllowed) ||
      (state === 'allowed' && !assetAllowed) ||
      (state === 'disliked' && !assetDisliked) ||
      (state === 'not-yet' && (assetAllowed || assetDisliked))
    )
      continue;
    if (filters.license && filters.license !== asset.license) continue;
    builder.add(catalogTaxonomy(asset, packSets));
  }
  if (atlas && collection && pack) {
    const assignment = atlasTaxonomy(collection, packSets);
    const atlasIds = (values: Iterable<string>) => [...values].map(atlasRow).filter(isNumber);
    let allowedRows: number[] | undefined;
    let excludedRows: number[] = [];
    if (scoped || state === 'allowed') {
      allowedRows = packs.has(ATLAS_PACK) ? undefined : atlasIds(ids);
      excludedRows = atlasIds(excluded);
      if (scoped && state && state !== 'allowed') allowedRows = [];
    } else if (state === 'disliked') {
      allowedRows = atlasIds([...disliked].filter((id) => isDisliked(id, ATLAS_PACK)));
    } else if (state === 'not-yet') {
      if (packs.has(ATLAS_PACK)) {
        allowedRows = atlasIds([...excluded].filter((id) => !isDisliked(id, ATLAS_PACK)));
      } else {
        excludedRows = atlasIds(
          [...new Set([...ids, ...disliked])].filter((id) => isAllowed(id, ATLAS_PACK) || isDisliked(id, ATLAS_PACK)),
        );
      }
    }
    const matches =
      (!filters.view || assignment.views.includes(filters.view)) &&
      (!filters.camera || assignment.cameras.includes(filters.camera)) &&
      (!filters.license || assignment.license === filters.license);
    if (matches && (allowedRows === undefined || allowedRows.length)) {
      if (!existsSync(atlasDatabasePath(atlas.root))) throw new Error('atlas taxonomy is unavailable');
      let { total } = searchAtlasPage(
        atlas.root,
        atlas.cards,
        {},
        -1,
        1,
        true,
        true,
        allowedRows,
        allowedRows === undefined ? [] : excludedRows,
      );
      if (allowedRows === undefined && excludedRows.length) {
        // Point lookups avoid scanning every atlas row for a small set of exclusions.
        total -= searchAtlasPage(atlas.root, atlas.cards, {}, -1, 1, true, true, excludedRows).total;
      }
      if (total) builder.add(assignment, total);
    }
  }
  return builder.result();
}

function isNumber(value: number | undefined): value is number {
  return value !== undefined;
}
