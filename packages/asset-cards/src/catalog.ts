import { CATALOG_KINDS, catalogKind, type CatalogKind } from './catalog-kind.js';
import { ATLAS_COLLECTION_ID, ATLAS_PACK, ATLAS_VERSION, isAtlasSpriteId, searchAtlasPage } from './atlas.js';
import { catalogMedia, type CatalogMedia } from './catalog-media.js';
import type { RecoveredMedia } from './catalog-recover.js';
import { packOf } from './families.js';
import { statusAllowed } from './search.js';
import type { CardIndex, ResolvedCard, Rights } from './types.js';

export type CatalogPackInput = {
  id: string;
  vendor?: string;
  title?: string;
  license?: string;
  store_url?: string;
  card?: string | null;
  version?: string;
  category?: string | null;
  asset_cards?: number;
};
export type CatalogPack = {
  id: string;
  vendor: string;
  title: string;
  storeUrl: string | null;
  counts: Partial<Record<CatalogKind, number>>;
  license: string;
  rights: (Omit<Rights, 'uses'> & { uses: string[]; attribution: string | null }) | null;
  aiGenerated: boolean;
};
export type CatalogAsset = {
  id: string;
  title: string;
  kind: CatalogKind;
  pack: Pick<CatalogPack, 'id' | 'vendor' | 'title' | 'storeUrl'>;
  license: string;
  rights: Omit<Rights, 'uses'> & { uses: string[]; attribution: string | null };
  aiGenerated: boolean;
  style: string | null;
  tags: string[];
  previews: CatalogMedia;
  usedIn: string[];
  clips: { name: string; duration_s: number; loop?: boolean }[];
};
export type CatalogIndex = {
  assets: CatalogAsset[];
  packs: CatalogPack[];
  catalogPackCount: number;
  recovered: Map<string, RecoveredMedia>;
  uncardedRoots: string[];
  atlas?: { root: string; cards: CardIndex };
};

/** Keep public store pages while dropping credentials, tracking parameters and fragments. */
export function safeStoreUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

/** Project the authoritative card index and pack catalogue without copying source assets. */
export function buildCatalog(index: CardIndex, inputs: readonly CatalogPackInput[]): CatalogIndex {
  const packs = new Map<string, CatalogPack>();
  for (const input of inputs)
    packs.set(input.id, {
      id: input.id,
      vendor: input.vendor ?? '',
      title: input.title ?? input.id,
      storeUrl: safeStoreUrl(input.store_url),
      counts: {},
      license: input.license ?? 'NOASSERTION',
      rights: null,
      aiGenerated: false,
    });
  // Map inspiration collections live beside packs and are indexed by `gm maps`.
  for (const card of Object.values(index.collections)) {
    if (!card.library_root?.startsWith('inspiration/')) continue;
    const id = packOf(card.id);
    if (!id || packs.has(id)) continue;
    packs.set(id, {
      id,
      vendor: card.collection_info?.vendor ?? '',
      title: card.title,
      storeUrl: null,
      counts: {},
      license: card.resolved.license,
      rights: null,
      aiGenerated: false,
    });
  }
  const assets: CatalogAsset[] = [];
  const recovered = new Map<string, RecoveredMedia>();
  for (const card of index.cards) {
    const packId = packOf(card.id);
    const pack = packId && packs.get(packId);
    if (!pack) continue;
    if (card.card_type === 'collection') {
      if (card.status === 'quarantined' || card.status === 'rejected') continue;
      pack.license = card.resolved.license;
      pack.rights = { ...card.resolved.rights, attribution: card.rights?.attribution ?? null };
      pack.aiGenerated = card.generation?.method === 'ai';
      addCatalogCounts(pack, card.collection_info?.counts ?? {});
      continue;
    }
    const kind = catalogKind(card.kind ?? '', card.subkind);
    const collection = card.collection ? index.collections[card.collection] : undefined;
    if (
      !kind ||
      card.status === 'quarantined' ||
      card.status === 'rejected' ||
      collection?.status === 'quarantined' ||
      collection?.status === 'rejected'
    )
      continue;
    const packInfo = { id: pack.id, vendor: pack.vendor, title: pack.title, storeUrl: pack.storeUrl };
    assets.push(toCatalogAsset(card, kind, packInfo, collection));
    const version = /@([^@/]+)$/.exec(card.id)?.[1];
    const primary = card.source?.files.find((file) => file.role === 'primary');
    const sourcePath =
      version &&
      version !== '.' &&
      version !== '..' &&
      primary &&
      !primary.path.startsWith('/') &&
      !primary.path.split(/[\\/]/).includes('..')
        ? `packs/${pack.id}/${version}/extracted/${primary.path}`
        : undefined;
    recovered.set(card.id, { rights: card.resolved.rights, previews: card.previews ?? {}, sourcePath });
  }
  const result = {
    packs: [...packs.values()].sort((a, b) => a.id.localeCompare(b.id)),
    assets,
    recovered,
    catalogPackCount: inputs.length,
    uncardedRoots: [],
  };
  return result;
}

/** Broad totals may include the detailed keys; count their remainder only once. */
export function addCatalogCounts(pack: CatalogPack, counts: Record<string, number | undefined>): void {
  for (const [key, count] of Object.entries(counts)) {
    if (count === undefined) continue;
    const kind = catalogKind(key);
    const children = Object.entries(counts).filter(
      ([other]) => other.startsWith(`${key}/`) && !other.slice(key.length + 1).includes('/'),
    );
    const remainder = Math.max(0, count - children.reduce((sum, [, childCount]) => sum + (childCount ?? 0), 0));
    if (kind) pack.counts[kind] = (pack.counts[kind] ?? 0) + remainder;
  }
}

export function toCatalogAsset(
  card: ResolvedCard,
  kind: CatalogKind,
  pack: CatalogAsset['pack'],
  collection: ResolvedCard | undefined,
): CatalogAsset {
  const previews = catalogMedia(card);
  if (isAtlasSpriteId(card.id)) previews.thumb = `/api/catalog/assets/${encodeURIComponent(card.id)}/media/thumb`;
  const asset: CatalogAsset = {
    id: card.id,
    title: card.title,
    kind,
    pack,
    license: card.resolved.license,
    rights: { ...card.resolved.rights, attribution: (card.rights ?? collection?.rights)?.attribution ?? null },
    aiGenerated: card.generation?.method === 'ai',
    style: card.resolved.style_family ?? null,
    tags: [
      ...new Set([
        ...(card.describe?.objects ?? []),
        ...(card.describe?.keywords ?? []),
        ...(card.describe?.moods ?? []),
      ]),
    ],
    previews,
    usedIn: [],
    clips: [...(card.anim?.clips ?? card.rig?.clips ?? [])].map(({ name, duration_s, loop }) => ({
      name,
      duration_s,
      ...(loop === undefined ? {} : { loop }),
    })),
  };
  const describe = card.describe;
  extraSearchText.set(
    asset,
    [
      describe?.description,
      ...(describe?.hints ?? []),
      ...(describe?.roles ?? []),
      ...(describe?.genre ?? []),
      ...(describe?.instruments ?? []),
      describe?.world,
      ...(card.resolved.environments ?? []),
      ...(card.resolved.settings ?? []),
      card.kind,
      card.subkind,
      ...(card.source?.files ?? []).map((file) => file.path),
      ...(card.sprite?.animations ?? []).map((animation) => animation.name),
      ...(card.rig?.clips ?? []).flatMap((clip) => [clip.name, clip.canonical]),
      ...(card.anim?.clips ?? []).flatMap((clip) => [clip.name, clip.canonical]),
    ].join(' '),
  );
  searchableStatus.set(asset, statusAllowed(card.kind, card.status));
  return asset;
}

export type CatalogQuery = {
  words?: string;
  kind?: CatalogKind;
  pack?: string;
  style?: string;
  license?: string;
  use?: string;
  aiGenerated?: boolean;
};

const searchableText = new WeakMap<CatalogAsset, string>();
const extraSearchText = new WeakMap<CatalogAsset, string>();
const searchableStatus = new WeakMap<CatalogAsset, boolean>();
export function registerRecoveredSearch(
  asset: CatalogAsset,
  kind: string,
  status: ResolvedCard['status'],
  text: string,
): void {
  searchableStatus.set(asset, statusAllowed(kind, status));
  extraSearchText.set(asset, text);
}
const postingsByIndex = new WeakMap<CatalogIndex, Map<string, Uint32Array>>();
function searchTokens(text: string): string[] {
  return text
    .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word));
}
function textOf(asset: CatalogAsset): string {
  let text = searchableText.get(asset);
  if (text === undefined) {
    text = [
      asset.id,
      asset.title,
      asset.kind,
      asset.pack.id,
      asset.pack.title,
      asset.pack.vendor,
      asset.style,
      asset.license,
      ...asset.rights.uses,
      ...asset.tags,
      extraSearchText.get(asset),
    ].join(' ');
    text = ` ${searchTokens(text).join(' ')} `;
    searchableText.set(asset, text);
  }
  return text;
}

/** Prepare stable ordering and searchable text once when rebuilding the projection. */
export function prepareCatalog(index: CatalogIndex): void {
  index.assets.sort((a, b) => a.id.localeCompare(b.id));
  const gramsOf = (asset: CatalogAsset) => {
    const text = textOf(asset);
    const grams = new Set<string>();
    for (let at = 0; at + 3 <= text.length; at++) grams.add(text.slice(at, at + 3));
    return grams;
  };
  const counts = new Map<string, number>();
  for (const asset of index.assets) for (const gram of gramsOf(asset)) counts.set(gram, (counts.get(gram) ?? 0) + 1);
  const postings = new Map<string, Uint32Array>();
  const offsets = new Map<string, number>();
  for (const [gram, count] of counts) {
    postings.set(gram, new Uint32Array(count));
    offsets.set(gram, 0);
  }
  for (let position = 0; position < index.assets.length; position++) {
    for (const gram of gramsOf(index.assets[position]!)) {
      const offset = offsets.get(gram)!;
      postings.get(gram)![offset] = position;
      offsets.set(gram, offset + 1);
    }
  }
  postingsByIndex.set(index, postings);
}

/** Identical deterministic ordering for every caller of the catalogue. */
export function searchCatalog(index: CatalogIndex, query: CatalogQuery, usePostings = true): CatalogAsset[] {
  const words = searchTokens(query.words ?? '');
  if (usePostings && !postingsByIndex.has(index)) prepareCatalog(index);
  const postings = usePostings ? postingsByIndex.get(index) : undefined;
  let candidates: Uint32Array | undefined;
  for (const word of postings ? words : []) {
    for (let at = 0; at + 3 <= word.length; at++) {
      const list = postings!.get(word.slice(at, at + 3));
      if (!list) return [];
      if (!candidates || list.length < candidates.length) candidates = list;
    }
  }
  const matches = (asset: CatalogAsset) => {
    if (searchableStatus.get(asset) === false) return false;
    if (query.kind && asset.kind !== query.kind) return false;
    if (query.pack && asset.pack.id !== query.pack) return false;
    if (query.style && asset.style !== query.style) return false;
    if (query.license && asset.license !== query.license) return false;
    if (query.use && !asset.rights.uses.some((use) => use === query.use)) return false;
    if (query.aiGenerated !== undefined && asset.aiGenerated !== query.aiGenerated) return false;
    return words.length === 0 || words.every((word) => textOf(asset).includes(` ${word} `));
  };
  if (!candidates) return index.assets.filter(matches);
  const result: CatalogAsset[] = [];
  for (const position of candidates) {
    const asset = index.assets[position]!;
    if (matches(asset)) result.push(asset);
  }
  return result;
}

const ATLAS_PREFIX = `t1:${ATLAS_PACK}/sprites/`;
function atlasRow(id: string): number | undefined {
  if (!id.startsWith(ATLAS_PREFIX) || !id.endsWith(`@${ATLAS_VERSION}`)) return;
  const value = id.slice(ATLAS_PREFIX.length, -`@${ATLAS_VERSION}`.length);
  if (!/^\d+$/.test(value)) return;
  const number = Number(value);
  return Number.isSafeInteger(number) && String(number) === value ? number : undefined;
}

function compareIds(a: string, b: string): number {
  const left = atlasRow(a);
  const right = atlasRow(b);
  return left !== undefined && right !== undefined ? left - right : a.localeCompare(b);
}

/** Merge bounded atlas pages with indexed cards in one stable cursor order. */
export function searchCatalogPage(
  index: CatalogIndex,
  query: CatalogQuery,
  limit: number,
  cursor?: string,
  includeFacets = true,
) {
  const ordinary = searchCatalog(index, query, includeFacets);
  const facets: Record<string, Record<string, number>> = {
    kind: Object.fromEntries(CATALOG_KINDS.map((value) => [value, 0])),
    pack: Object.create(null) as Record<string, number>,
    style: Object.create(null) as Record<string, number>,
    license: Object.create(null) as Record<string, number>,
    use: Object.create(null) as Record<string, number>,
    aiGenerated: Object.create(null) as Record<string, number>,
  };
  const count = (asset: CatalogAsset, amount: number) => {
    const add = (name: string, value: string) => {
      const bucket = facets[name]!;
      bucket[value] = (bucket[value] ?? 0) + amount;
    };
    add('kind', asset.kind);
    add('pack', asset.pack.id);
    if (asset.style) add('style', asset.style);
    add('license', asset.license);
    add('aiGenerated', String(asset.aiGenerated));
    for (const use of asset.rights.uses) add('use', use);
  };
  if (includeFacets) for (const asset of ordinary) count(asset, 1);
  const pack = index.packs.find((item) => item.id === ATLAS_PACK);
  const collection = index.atlas?.cards.collections[ATLAS_COLLECTION_ID];
  let atlas: CatalogAsset[] = [];
  if (
    index.atlas &&
    pack &&
    collection &&
    (!query.kind || query.kind === 'sprite') &&
    (!query.pack || query.pack === pack.id)
  ) {
    const packInfo = { id: pack.id, vendor: pack.vendor, title: pack.title, storeUrl: pack.storeUrl };
    const exemplar = toCatalogAsset(collection, 'sprite', packInfo, collection);
    if (
      (!query.style || exemplar.style === query.style) &&
      (!query.license || exemplar.license === query.license) &&
      query.aiGenerated !== false
    ) {
      const cursorRow = cursor ? atlasRow(cursor) : undefined;
      const after = cursorRow ?? -1;
      const beforeAtlas = !cursor || cursorRow !== undefined || cursor.localeCompare(ATLAS_PREFIX) < 0;
      const result = searchAtlasPage(
        index.atlas.root,
        index.atlas.cards,
        {
          words: (query.words ?? '').split(/\s+/).filter(Boolean),
          kind: 'sprite',
          use: query.use as import('@ogm/contracts').Use | undefined,
        },
        after,
        beforeAtlas ? limit + 1 : 0,
        !query.use,
        includeFacets,
      );
      if (includeFacets) count(exemplar, result.total);
      atlas = result.cards.map((card) => toCatalogAsset(card, 'sprite', packInfo, collection));
    }
  }
  const candidates = [...ordinary.filter((asset) => !cursor || compareIds(asset.id, cursor) > 0), ...atlas];
  candidates.sort((a, b) => compareIds(a.id, b.id));
  const assets = candidates.slice(0, limit);
  return { assets, facets, nextCursor: candidates.length > limit ? (assets.at(-1)?.id ?? null) : null };
}
