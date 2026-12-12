import { catalogTaxonomyTree, type CatalogIndex, type CatalogTaxonomyOptions } from '@ogm/asset-cards';

type Tree = Awaited<ReturnType<typeof catalogTaxonomyTree>>;
type Entry = { pending: boolean; value: Promise<Tree> };
const indexes = new WeakMap<CatalogIndex, Map<string, Entry>>();

/** Coalesce identical requests and bound concurrent scans of a catalogue generation. */
export function cachedTaxonomyTree(index: CatalogIndex, options: CatalogTaxonomyOptions): Promise<Tree> | undefined {
  let entries = indexes.get(index);
  if (!entries) indexes.set(index, (entries = new Map()));
  const sorted = (items: readonly string[] | undefined) => (items ? [...new Set(items)].sort() : undefined);
  const key = JSON.stringify({
    generation: index.generation,
    length: index.assets.length,
    view: options.view,
    camera: options.camera,
    license: options.license,
    ids: sorted(options.allowedIds),
    packs: sorted(options.allowedPacks),
    excluded: sorted(options.excludedIds),
    disliked: sorted(options.dislikedIds),
    all: options.all,
    state: options.state,
  });
  const hit = entries.get(key);
  if (hit) {
    entries.delete(key);
    entries.set(key, hit);
    return hit.value;
  }
  if ([...entries.values()].some((entry) => entry.pending)) return undefined;
  while (entries.size >= 16) entries.delete(entries.keys().next().value!);
  const entry: Entry = { pending: true, value: catalogTaxonomyTree(index, options) };
  entries.set(key, entry);
  void entry.value.then(
    () => {
      entry.pending = false;
    },
    () => {
      entries.delete(key);
    },
  );
  return entry.value;
}
