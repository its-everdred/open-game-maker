import { ApiError } from '../../lib/api/client';
import type { Asset, Page } from '../catalogue/api';

export type AdjustAsset = Asset & { cardType?: 'collection' };
export type AdjustPage = Omit<Page, 'assets'> & { assets: AdjustAsset[] };

export type AdjustCatalogFilters = {
  kind?: string;
  style?: string;
  pack?: string;
  query?: string;
  allowAiGenerated: boolean;
};

/** The server unions games across packs, so a game using two assets still counts once. */
export async function fetchAdjustUsage(
  packIds: readonly string[],
  allowAiGenerated: boolean,
  signal?: AbortSignal,
): Promise<number> {
  if (!packIds.length) return 0;
  const params = new URLSearchParams();
  for (const id of [...new Set(packIds)].sort()) params.append('pack', id);
  if (!allowAiGenerated) params.set('aiGenerated', 'false');
  const response = await fetch(`/api/catalog/usage?${params}`, { credentials: 'include', signal });
  if (!response.ok) throw new ApiError(response.status, 'Catalogue usage unavailable');
  return ((await response.json()) as { count: number }).count;
}

/** Match either choice within each axis, then intersect the world and vibe packs. */
export async function fetchAdjustMatches(
  kind: string,
  worlds: readonly string[],
  vibes: readonly string[],
  allowAiGenerated: boolean,
  signal?: AbortSignal,
): Promise<string[]> {
  const kinds = kind === 'sprite' ? ['sprite', 'sheet', 'tile'] : [kind];
  async function findPacks(terms: readonly string[]): Promise<Set<string>> {
    const packs = new Set<string>();
    for (const assetKind of kinds) {
      for (const term of terms.length ? terms : ['']) {
        const page = await fetchAdjustPage(
          { kind: assetKind, query: term.trim().slice(0, 200), allowAiGenerated },
          undefined,
          signal,
        );
        for (const [id, count] of Object.entries(page.facets?.pack ?? {})) if (count > 0) packs.add(id);
      }
    }
    return packs;
  }
  if (!worlds.length) return [...(await findPacks(vibes))].sort();
  const worldPacks = await findPacks(worlds);
  if (!vibes.length) return [...worldPacks].sort();
  const vibePacks = await findPacks(vibes);
  return [...vibePacks].filter((id) => worldPacks.has(id)).sort();
}

/** Adjust only offers assets the game is allowed to use. */
export async function fetchAdjustPage(
  filters: AdjustCatalogFilters,
  cursor?: string,
  signal?: AbortSignal,
): Promise<AdjustPage> {
  const params = new URLSearchParams({ use: 'in-game', limit: '100' });
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.style) params.set('style', filters.style);
  if (filters.pack) params.set('pack', filters.pack);
  if (filters.query) params.set('q', filters.query);
  if (!filters.allowAiGenerated) params.set('aiGenerated', 'false');
  if (cursor) params.set('cursor', cursor);
  const response = await fetch(`/api/catalog/assets?${params}`, { credentials: 'include', signal });
  if (!response.ok) throw new ApiError(response.status, 'Catalogue unavailable');
  return response.json() as Promise<AdjustPage>;
}

/** Consume the complete iterator before saving; repeated cursors fail instead of silently truncating a group. */
export async function* iterateAdjustAssets(filters: AdjustCatalogFilters, signal?: AbortSignal) {
  const cursors = new Set<string>();
  const assetIds = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await fetchAdjustPage(filters, cursor, signal);
    for (const asset of page.assets) {
      if (assetIds.has(asset.id)) continue;
      assetIds.add(asset.id);
      yield asset;
    }
    cursor = page.nextCursor ?? undefined;
    if (cursor && cursors.has(cursor)) throw new Error('Catalogue cursor repeated');
    if (cursor) cursors.add(cursor);
  } while (cursor);
}
