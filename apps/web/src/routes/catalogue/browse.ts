import type { Query } from './api';

/** What a browse level narrows the catalogue to; each list matches any one of its values. */
export type Scope = { kind?: string[]; style?: string[]; pack?: string[]; type?: string[]; tag?: string[] };
/** A drill level below a group: style cards, pack cards, type cards, or the audio pack list. */
type Next = 'styles' | 'packs' | 'types' | 'audio';
export type Group = { id: string; title: string; icon: string; scope: Scope; next: Next | Group[] };

const twoD = ['sprite', 'tile', 'sheet', 'effect', 'map'];
export const groups: Group[] = [
  {
    id: 'art',
    title: 'Art',
    icon: 'art',
    scope: { kind: [...twoD, 'model', 'animation'] },
    next: [
      { id: '2d', title: '2D', icon: 'sprite', scope: { kind: twoD }, next: 'styles' },
      { id: '3d', title: '3D', icon: 'model', scope: { kind: ['model', 'animation'] }, next: 'styles' },
    ],
  },
  {
    id: 'audio',
    title: 'Audio',
    icon: 'audio',
    scope: { kind: ['music', 'sfx', 'voice'] },
    next: [
      { id: 'music', title: 'Music', icon: 'music', scope: { kind: ['music'] }, next: 'types' },
      { id: 'sfx', title: 'Sound effects', icon: 'sfx', scope: { kind: ['sfx'] }, next: 'types' },
      { id: 'voice', title: 'Voices', icon: 'voice', scope: { kind: ['voice'] }, next: 'audio' },
      {
        id: 'ui-sounds',
        title: 'Interface sounds',
        icon: 'ui-sound',
        scope: { kind: ['sfx'], type: ['ui'] },
        next: 'audio',
      },
    ],
  },
  {
    id: 'interface',
    title: 'Interface',
    icon: 'ui-kit',
    scope: { kind: ['ui-kit', 'font'] },
    next: [
      { id: 'ui-kit', title: 'UI kits', icon: 'ui-kit', scope: { kind: ['ui-kit'] }, next: 'styles' },
      { id: 'font', title: 'Fonts', icon: 'font', scope: { kind: ['font'] }, next: 'packs' },
    ],
  },
];

/** Style families shown as one card each; low-poly variants read as one style when browsing. */
export const styleGroups: { id: string; title: string; styles: string[] }[] = [
  { id: 'pixel', title: 'Pixel art', styles: ['pixel-art'] },
  { id: 'isometric', title: 'Isometric', styles: ['isometric-2d'] },
  { id: 'cartoon', title: 'Cartoon', styles: ['flat-cartoon'] },
  { id: 'low-poly', title: 'Low poly', styles: ['simple-low-poly', 'chunky-low-poly', 'detailed-low-poly'] },
  { id: 'realistic', title: 'Realistic', styles: ['photoreal'] },
  { id: 'sketch', title: 'Sketch', styles: ['sketch'] },
];
/** Assets with no style family, or one that suits any style. */
const otherStyle = { id: 'other', title: 'Other', styles: ['any', 'none'] };

const kindTitles: Record<string, string> = {
  sprite: 'Sprites',
  tile: 'Tiles',
  sheet: 'Sheets',
  effect: 'Effects',
  map: 'Maps',
  model: 'Models',
  animation: 'Animations',
  music: 'Music',
  sfx: 'Sound effects',
  voice: 'Voices',
  'ui-kit': 'UI kits',
  font: 'Fonts',
};
const typeTitles: Record<string, string> = {
  ui: 'Interface',
  other: 'Other',
  fx: 'Effects',
  sfx: 'Sound effects',
  loop: 'Loops',
  track: 'Tracks',
  stinger: 'Stingers',
  ambience: 'Ambience',
  humanoid: 'Humanoids',
  nature: 'Nature',
  food: 'Food',
  foley: 'Foley',
  magic: 'Magic',
};

export function kindTitle(kind: string): string {
  return kindTitles[kind] ?? kind;
}

/** A type card or chip label: known names, else the plural of the type ("character" → "Characters"). */
export function typeTitle(type: string): string {
  if (typeTitles[type]) return typeTitles[type];
  const words = type.replace(/[-_]/g, ' ');
  const plural = /(s|sh|ch|x)$/.test(words)
    ? `${words}es`
    : /[^aeiou]y$/.test(words)
      ? `${words.slice(0, -1)}ies`
      : `${words}s`;
  return plural[0]!.toUpperCase() + plural.slice(1);
}

const styleLabels: Record<string, string> = {
  'isometric-2d': 'Isometric',
  'flat-cartoon': 'Cartoon',
  photoreal: 'Realistic',
  any: 'Any style',
  none: 'Unstyled',
};

/** A filter chip label for one style family ("chunky-low-poly" → "Chunky low poly"). */
export function styleLabel(style: string): string {
  const words = styleLabels[style] ?? style.replace(/-/g, ' ');
  return words[0]!.toUpperCase() + words.slice(1);
}

/** Sum a style facet into the browse style cards in a fixed order; a style the app does not know gets its own card. */
export function styleCards(facet: Record<string, number> = {}): { id: string; title: string; count: number }[] {
  const named = [...styleGroups, otherStyle];
  const known = new Set(named.flatMap((group) => group.styles));
  const sum = (styles: string[]) => styles.reduce((total, style) => total + (facet[style] ?? 0), 0);
  return [
    ...named.map((group) => ({ id: group.id, title: group.title, count: sum(group.styles) })),
    ...Object.keys(facet)
      .filter((style) => !known.has(style))
      .map((style) => ({ id: style, title: style, count: facet[style]! })),
  ].filter((card) => card.count > 0);
}

function styleGroup(id: string): { title: string; styles: string[] } {
  return [...styleGroups, otherStyle].find((item) => item.id === id) ?? { title: id, styles: [id] };
}

export type Crumb = { title: string; params: URLSearchParams };
export type Level = { level: 'groups'; groups: Group[] } | { level: 'styles' | 'packs' | 'types' | 'audio' | 'assets' };
/** Browse parameters, in drill order: each one is a step down from the one before it. */
const steps = ['at', 'style', 'sub', 'pack'] as const;
/** Filter parameters, kept apart from the browse path so filtering never moves the user. */
export const filterKeys = { kind: 'fkind', style: 'fstyle', pack: 'fpack', type: 'ftype', tag: 'ftag' } as const;
export type FilterKey = keyof typeof filterKeys;

function findGroup(id: string | null): { group: Group; path: Group[] } | undefined {
  const walk = (list: Group[], path: Group[]): { group: Group; path: Group[] } | undefined => {
    for (const group of list) {
      if (group.id === id) return { group, path: [...path, group] };
      if (Array.isArray(group.next)) {
        const found = walk(group.next, [...path, group]);
        if (found) return found;
      }
    }
  };
  return walk(groups, []);
}

/** A legacy `?kind=` link (from older menus and detail pages) opens the matching group. */
export function legacyGroup(kind: string | null): string | undefined {
  if (!kind) return;
  if (kind === 'ui-kit' || kind === 'font' || kind === 'music' || kind === 'sfx' || kind === 'voice') return kind;
  if (kind === 'model' || kind === 'animation') return '3d';
  if (twoD.includes(kind)) return '2d';
}

/**
 * Resolve the browse path in the URL to the scope it narrows to, the level shown next, and the trail of levels
 * above it. Only browse parameters are read here; filters and words narrow results separately.
 */
export function resolveBrowse(
  params: URLSearchParams,
  titles: { pack(id: string): string },
): { scope: Scope; view: Level; trail: Crumb[]; title: string } {
  const trailParams = (count: number) => {
    const next = new URLSearchParams();
    for (const key of steps.slice(0, count)) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    return next;
  };
  const found = findGroup(params.get('at'));
  if (!found) return { scope: {}, view: { level: 'groups', groups }, trail: [], title: 'Catalogue' };
  const trail: Crumb[] = [{ title: 'Catalogue', params: new URLSearchParams() }];
  for (const group of found.path.slice(0, -1))
    trail.push({ title: group.title, params: new URLSearchParams({ at: group.id }) });
  const { group } = found;
  let scope: Scope = { ...group.scope };
  let title = group.title;
  if (Array.isArray(group.next)) return { scope, view: { level: 'groups', groups: group.next }, trail, title };
  const style = params.get('style');
  const sub = params.get('sub');
  const pack = params.get('pack');
  if (group.next === 'styles' && style) {
    trail.push({ title, params: trailParams(1) });
    scope = { ...scope, style: styleGroup(style).styles };
    title = styleGroup(style).title;
  }
  if (group.next === 'types' && sub) {
    trail.push({ title, params: trailParams(1) });
    if (sub !== 'all') scope = { ...scope, type: [sub] };
    title = sub === 'all' ? `All ${group.title.toLowerCase()}` : typeTitle(sub);
    return { scope, view: { level: 'audio' }, trail, title };
  }
  if ((group.next === 'packs' || (group.next === 'styles' && style)) && pack) {
    trail.push({ title, params: trailParams(group.next === 'styles' ? 2 : 1) });
    return { scope: { ...scope, pack: [pack] }, view: { level: 'assets' }, trail, title: titles.pack(pack) };
  }
  const level = group.next === 'styles' && style ? 'packs' : group.next;
  return { scope, view: { level }, trail, title };
}

/** One step down: keep the path so far, set the next browse step and drop any filters (they belong to a level). */
export function drillParams(params: URLSearchParams, key: (typeof steps)[number], value: string): URLSearchParams {
  const next = new URLSearchParams();
  for (const step of steps) {
    if (step === key) break;
    const current = params.get(step);
    if (current) next.set(step, current);
  }
  next.set(key, value);
  const rig = params.get('rig');
  if (rig) next.set('rig', rig);
  return next;
}

/** The filters the user chose, read from the URL. */
export function readFilters(params: URLSearchParams): Scope {
  const filters: Scope = {};
  for (const [key, param] of Object.entries(filterKeys) as [FilterKey, string][]) {
    const values = params.getAll(param);
    if (values.length) filters[key] = values;
  }
  return filters;
}

/**
 * The query for a scope narrowed by filters and words. Each filter narrows inside its browse scope: a filter value
 * outside the scope cannot widen it. `except` leaves one filter out, so its own choices stay offered while the
 * other filters narrow them.
 */
export function scopeQuery(scope: Scope, filters: Scope, q: string, except?: FilterKey): Query {
  const query: Query = { q };
  for (const key of ['kind', 'style', 'pack', 'type', 'tag'] as const) {
    const base = scope[key];
    const chosen = (key === except ? undefined : filters[key])?.filter((value) => !base || base.includes(value));
    const values = chosen?.length ? chosen : base;
    if (values?.length) query[key] = values;
  }
  return query;
}
