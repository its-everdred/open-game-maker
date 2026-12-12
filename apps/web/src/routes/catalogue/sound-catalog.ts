import type { Facets, Query } from './api';

export type SoundType = 'all' | 'music' | 'sfx';
export type SoundSort = 'pack' | 'az' | 'za';
/** Only sounds a game may ship: a liked song becomes a wanted asset, and Finish refuses one without in-game rights. */
export function soundQuery(type: SoundType, category: string, words: string): Query {
  return {
    use: 'in-game',
    kind: type === 'all' ? ['music', 'sfx'] : type,
    ...(category ? { [type === 'sfx' ? 'type' : 'genre']: category } : {}),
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
