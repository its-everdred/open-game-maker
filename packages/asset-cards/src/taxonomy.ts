import { readFileSync } from 'node:fs';

/** Navigation vocabulary. Style families and packs are supplied by catalogue metadata. */
export const TAXONOMY = JSON.parse(readFileSync(new URL('../data/taxonomy.v1.json', import.meta.url), 'utf8')) as {
  version: 1;
  types: Label[];
  looks: Label[];
  content: Label[];
  audio: Label[];
  views: Label[];
};

type Label = { id: string; label: string };
type View = 'iso' | 'topdown' | 'side';
type Look = 'pixel-art' | 'low-poly' | 'hd' | '2d';
type Content = 'characters' | 'monsters' | 'environment' | 'items' | 'ui';
type AudioKind = 'music' | 'sfx' | 'ambience';

/** Facts about one asset, after the card's permitted collection inheritance has been resolved. */
export type TaxonomyEvidence = {
  id: string;
  pack: string;
  kind: string;
  subkind?: string;
  styleFamily?: string;
  set?: string;
  pixelArt?: boolean;
  drawnView?: string;
  pov?: readonly string[];
  genres?: readonly string[];
  moods?: readonly string[];
  roles?: readonly string[];
  license?: string;
};

export type TaxonomyAssignment = {
  id: string;
  pack: string;
  type: 'visual' | 'audio' | 'other';
  look: Look | null;
  family: string | null;
  content: Content | null;
  audioKind: AudioKind | null;
  audioStyles: string[];
  views: View[];
  cameras: string[];
  license: string | null;
};

const visualKinds = new Set([
  'sprite',
  'sheet',
  'tile',
  'model',
  'anim',
  'animation',
  'map',
  'texture',
  'vfx',
  'effect',
  'ui',
  'ui-kit',
  'font',
]);
const imageKinds = new Set(['sprite', 'sheet', 'tile', 'map', 'vfx', 'effect', 'ui', 'ui-kit', 'font']);
const views = new Set<string>(['iso', 'topdown', 'side']);
const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort();

function contentOf(kind: string, subkind: string, roles: readonly string[]): Content | null {
  if (kind === 'ui' || kind === 'ui-kit' || kind === 'font') return 'ui';
  if (roles.includes('enemy') || roles.includes('boss')) return 'monsters';
  if (['character', 'hero', 'npc'].includes(subkind)) return 'characters';
  if (['monster', 'enemy'].includes(subkind)) return 'monsters';
  if (
    ['environment', 'terrain', 'building', 'nature', 'kit', 'background', 'tile', 'map'].includes(subkind) ||
    kind === 'map' ||
    kind === 'tile'
  )
    return 'environment';
  if (['item', 'prop', 'weapon', 'food', 'pickup'].includes(subkind)) return 'items';
  return null;
}

/** Classify only supported facts: absence is unknown, not an invented tag. */
export function classifyTaxonomy(evidence: TaxonomyEvidence): TaxonomyAssignment {
  const kind = evidence.kind.toLowerCase();
  const subkind = (evidence.subkind ?? '').toLowerCase();
  const audio = ['audio', 'music', 'sfx', 'ambience', 'voice'].includes(kind);
  const visual = visualKinds.has(kind);
  const type = audio ? 'audio' : visual ? 'visual' : 'other';
  let look: Look | null = null;
  if (visual) {
    if (evidence.pixelArt === true || evidence.styleFamily === 'pixel-art') look = 'pixel-art';
    else if (evidence.styleFamily?.includes('low-poly')) look = 'low-poly';
    else if (evidence.styleFamily === 'photoreal') look = 'hd';
    else if (imageKinds.has(kind) || evidence.styleFamily === 'isometric-2d') look = '2d';
  }
  const audioDetail = (kind === 'audio' ? subkind : kind).split('/')[0];
  const audioKind: AudioKind | null = ['music', 'sfx', 'ambience'].includes(audioDetail)
    ? (audioDetail as AudioKind)
    : null;
  const pov = unique(evidence.pov ?? []);
  const is3d = kind === 'model' || kind === 'anim' || kind === 'animation';
  return {
    id: evidence.id,
    pack: evidence.pack,
    type,
    look,
    family: visual ? (evidence.set ?? null) : null,
    content: visual ? contentOf(kind, subkind, evidence.roles ?? []) : null,
    audioKind: audio ? audioKind : null,
    audioStyles: audio ? unique([...(evidence.genres ?? []), ...(evidence.moods ?? [])]) : [],
    views:
      look === 'pixel-art' && !is3d && evidence.drawnView && views.has(evidence.drawnView)
        ? [evidence.drawnView as View]
        : [],
    cameras: is3d ? pov : [],
    license: evidence.license ?? null,
  };
}

export type TaxonomyNode = { id: string; label: string; count: number; children: TaxonomyNode[] };
export type TaxonomyFilter = { allowedIds?: ReadonlySet<string>; view?: View; camera?: string; license?: string };

/** Incremental builder so large catalogues need not materialize another array of assignments. */
export function taxonomyTreeBuilder(filter: TaxonomyFilter = {}) {
  const roots: TaxonomyNode[] = [];
  const coverage = { type: 0, look: 0, family: 0, content: 0, audioKind: 0, audioStyle: 0, view: 0, license: 0 };
  let total = 0;
  const indexes = new WeakMap<TaxonomyNode[], Map<string, TaxonomyNode>>();
  const label = (id: string, labels: Label[]) => labels.find((entry) => entry.id === id)?.label ?? id;
  const add = (siblings: TaxonomyNode[], id: string, name: string, weight: number) => {
    let index = indexes.get(siblings);
    if (!index) indexes.set(siblings, (index = new Map()));
    let node = index.get(id);
    if (!node) {
      node = { id, label: name, count: 0, children: [] };
      siblings.push(node);
      index.set(id, node);
    }
    node.count += weight;
    return node.children;
  };
  const include = (item: TaxonomyAssignment, weight = 1) => {
    if (!Number.isSafeInteger(weight) || weight < 1) throw new Error('taxonomy weight must be a positive integer');
    if (filter.allowedIds && !filter.allowedIds.has(item.id)) return;
    if (filter.view && !item.views.includes(filter.view)) return;
    if (filter.camera && !item.cameras.includes(filter.camera)) return;
    if (filter.license && item.license !== filter.license) return;
    total += weight;
    if (item.type !== 'other') coverage.type += weight;
    if (item.look) coverage.look += weight;
    if (item.family) coverage.family += weight;
    if (item.content) coverage.content += weight;
    if (item.audioKind) coverage.audioKind += weight;
    if (item.audioStyles.length) coverage.audioStyle += weight;
    if (item.views.length) coverage.view += weight;
    if (item.license && item.license !== 'NOASSERTION') coverage.license += weight;
    const root = add(roots, item.type, label(item.type, TAXONOMY.types), weight);
    if (item.type === 'visual') {
      const look = add(root, item.look ?? 'unknown', label(item.look ?? 'unknown', TAXONOMY.looks), weight);
      const family = add(look, item.family ?? 'unknown', item.family ?? 'Unknown', weight);
      const content = add(
        family,
        item.content ?? 'unknown',
        label(item.content ?? 'unknown', TAXONOMY.content),
        weight,
      );
      add(content, item.pack, item.pack, weight);
    } else if (item.type === 'audio') {
      const kind = add(root, item.audioKind ?? 'unknown', label(item.audioKind ?? 'unknown', TAXONOMY.audio), weight);
      for (const style of item.audioStyles.length ? item.audioStyles : ['unknown']) {
        const styles = add(kind, style, style === 'unknown' ? 'Unknown' : style, weight);
        add(styles, item.pack, item.pack, weight);
      }
    } else add(root, item.pack, item.pack, weight);
  };
  const sort = (nodes: TaxonomyNode[]) => {
    nodes.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
    for (const node of nodes) sort(node.children);
  };
  return {
    add: include,
    result() {
      sort(roots);
      return { version: TAXONOMY.version, total, coverage: { ...coverage }, nodes: roots };
    },
  };
}

/** Build a counted tree. Multi-valued audio styles are counted once in each distinct child. */
export function taxonomyTree(entries: readonly TaxonomyAssignment[], filter: TaxonomyFilter = {}) {
  const builder = taxonomyTreeBuilder(filter);
  for (const entry of entries) builder.add(entry);
  return builder.result();
}
