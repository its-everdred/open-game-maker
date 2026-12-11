import { catalogueMediaUrl, type CataloguePack, type Facets, type Query } from '../catalogue/api';

export type SoundType = 'all' | 'music' | 'sfx';
export type SoundSort = 'az' | 'artist' | 'length';
export type SoundFilters = { type: SoundType; genres: string[]; artists: string[]; sort: SoundSort };

export const defaultSoundFilters: SoundFilters = { type: 'music', genres: [], artists: [], sort: 'az' };

export type SoundPack = { id: string; title: string; artist: string; count: number; cover?: string };
export type SoundArtist = { name: string; packs: SoundPack[] };

/** Music genres are the cards' `describe.genre`; an effect's "genre" is its catalogue type (ui, foley, impact…). */
export function genreFacet(type: SoundType): 'genre' | 'type' {
  return type === 'sfx' ? 'type' : 'genre';
}

/** Only sounds a game may ship: a liked song becomes a wanted asset, and Finish refuses one without in-game rights. */
export function soundQuery(filters: SoundFilters, words: string): Query {
  return {
    use: 'in-game',
    kind: filters.type === 'all' ? ['music', 'sfx'] : filters.type,
    ...(filters.genres.length ? { [genreFacet(filters.type)]: filters.genres } : {}),
    ...(words.trim() ? { q: words.trim() } : {}),
  };
}

/** Facet values with at least one match, most common first. */
export function facetValues(facets: Facets | undefined, name: string): { value: string; count: number }[] {
  return Object.entries(facets?.[name] ?? {})
    .filter(([, count]) => count > 0)
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** The packs that hold matching sounds, grouped by their artist (the pack's vendor) and sorted for the list. */
export function groupSoundPacks(
  facets: Facets | undefined,
  packs: readonly CataloguePack[],
  filters: Pick<SoundFilters, 'artists' | 'sort'>,
): SoundArtist[] {
  const byId = new Map(packs.map((pack) => [pack.id, pack]));
  const artists = new Map<string, SoundPack[]>();
  for (const { value: id, count } of facetValues(facets, 'pack')) {
    const pack = byId.get(id);
    const artist = artistName(pack?.vendor) ?? 'Other';
    if (filters.artists.length && !filters.artists.includes(artist)) continue;
    const list = artists.get(artist) ?? [];
    list.push({ id, title: pack?.title ?? id, artist, count, cover: catalogueMediaUrl(pack?.cover) });
    artists.set(artist, list);
  }
  const byName = (a: { title: string }, b: { title: string }) =>
    a.title.localeCompare(b.title, undefined, { numeric: true });
  const result = [...artists].map(([name, list]) => ({ name, packs: list.sort(byName) }));
  return filters.sort === 'artist'
    ? result.sort((a, b) => b.packs.length - a.packs.length || a.name.localeCompare(b.name))
    : result.sort((a, b) => a.name.localeCompare(b.name));
}

/** Every artist with matching sounds and how many of their packs match, for the artist filter. */
export function soundArtists(facets: Facets | undefined, packs: readonly CataloguePack[]): SoundArtist[] {
  return groupSoundPacks(facets, packs, { artists: [], sort: 'artist' });
}

/** Vendor ids are lower-case slugs (`sidetrax`, `kenney`); show them as names. */
export function artistName(vendor: string | undefined): string | undefined {
  const name = vendor?.trim();
  if (!name) return undefined;
  if (/[A-Z ]/.test(name)) return name;
  return name
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');
}

export function genreLabel(value: string): string {
  if (value === 'ui') return 'UI';
  return value
    .split('-')
    .map((word) => (word ? word[0]!.toUpperCase() + word.slice(1) : word))
    .join('-');
}

/** Songs read as minutes (2:08); short effects as seconds (0.7 s). */
export function soundLength(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 10) return `${Math.max(0.1, seconds).toFixed(1)} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const COVER_TOKENS = [
  '--ogm-role-working',
  '--ogm-role-create',
  '--ogm-role-agents',
  '--ogm-role-go',
  '--ogm-role-needs-you',
  '--ogm-role-focus',
  '--ogm-resource-minerals-2',
  '--ogm-resource-gas-2',
] as const;

/** A stable token colour per pack for its cover when the pack has no art. */
export function packCover(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `var(${COVER_TOKENS[hash % COVER_TOKENS.length]})`;
}
