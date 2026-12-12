import type { CatalogAsset } from './catalog.js';

export { rememberCatalogTaxonomy } from './catalog-taxonomy.js';
export const searchableStatus = new WeakMap<CatalogAsset, boolean>();
export const generatedSets = new WeakMap<CatalogAsset, string>();
export const catalogAssetVisible = (asset: CatalogAsset) => searchableStatus.get(asset) !== false;
