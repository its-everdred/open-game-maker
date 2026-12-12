import { catalogueAsset, previewUrl } from '../catalogue/api';
import { ApiError } from '../../lib/api/client';
import { ATLAS_PACK, atlasGroupChoice, isAtlasAsset } from './adjust-atlas';
import type { StyleChoice } from './catalog';
import { iterateAdjustAssets, type AdjustAsset, type AdjustCatalogFilters } from './adjust-catalog';
import type { AdjustInventoryAsset } from './adjust-resolve';
import type { AdjustSelection } from './adjust-selection';

type Sources = {
  iterate(filters: AdjustCatalogFilters, signal?: AbortSignal): AsyncIterable<AdjustAsset>;
  asset(id: string, signal?: AbortSignal): Promise<AdjustAsset>;
};

/** Expand selected groups using the complete rights-filtered catalogue before making any writes. */
export async function loadAdjustInventory(
  selection: AdjustSelection,
  styles: readonly StyleChoice[],
  allowAiGenerated: boolean,
  signal?: AbortSignal,
  sources: Sources = { iterate: iterateAdjustAssets, asset: catalogueAsset },
): Promise<AdjustInventoryAsset[]> {
  const setById = new Map(styles.map((style) => [style.id, style]));
  const setIdsByPack = new Map<string, Set<string>>();
  for (const style of styles) {
    for (const pack of style.packs) {
      const sets = setIdsByPack.get(pack.id) ?? new Set<string>();
      sets.add(style.id);
      setIdsByPack.set(pack.id, sets);
    }
  }
  const packs = new Set(Object.keys(selection.pack));
  for (const id of Object.keys(selection.set)) {
    const style = setById.get(id);
    if (!style) throw new Error('Selected asset set is unavailable');
    for (const pack of style.packs) packs.add(pack.id);
  }
  for (const id of packs) if (!setIdsByPack.has(id)) throw new Error('Selected asset pack is unavailable');
  packs.delete(ATLAS_PACK);
  const inventory = new Map<string, AdjustInventoryAsset>();
  const add = (asset: AdjustAsset) => {
    if (asset.cardType === 'collection') return;
    if (!asset.rights.uses.includes('in-game') || (!allowAiGenerated && asset.aiGenerated))
      throw new Error('Selected asset cannot be used in this game');
    inventory.set(asset.id, {
      id: asset.id,
      packId: asset.pack.id,
      setIds: [...(setIdsByPack.get(asset.pack.id) ?? [])],
      kind: asset.kind,
      title: asset.title,
      thumbnail: previewUrl(asset),
      usedInCount: new Set(asset.usedIn.map((entry) => entry.game)).size,
    });
  };
  for (const pack of packs) {
    for await (const asset of sources.iterate({ pack, allowAiGenerated }, signal)) add(asset);
  }
  for (const id of Object.keys(selection.asset)) {
    // Removal must still work if the selected asset was deleted or its rights changed.
    if (
      !inventory.has(id) &&
      selection.asset[id] === 'avoid' &&
      isAtlasAsset(id) &&
      atlasGroupChoice(selection, styles) === 'want'
    ) {
      try {
        const asset = await sources.asset(id, signal);
        if (asset.rights.uses.includes('in-game') && (allowAiGenerated || !asset.aiGenerated)) add(asset);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
      }
    }
    if (!inventory.has(id) && selection.asset[id] === 'avoid') {
      inventory.set(id, { id, packId: '', setIds: [] });
      continue;
    }
    if (!inventory.has(id)) add(await sources.asset(id, signal));
    if (!inventory.has(id)) throw new Error('Selected asset is unavailable');
  }
  return [...inventory.values()];
}
