import { classifyTaxonomy } from './taxonomy.js';
import type { AssetCard } from '@ogm/contracts';
import type { ResolvedCard } from './types.js';

const cameraIds: Record<string, string> = {
  isometric: 'iso',
  'top-down': 'topdown',
  side: 'side',
  'third-person': 'follow',
  'first-person': 'fps',
};

/** Preserve both C3 describe fields and the pack importer's top-level metadata. */
export function taxonomyCardContext(card: ResolvedCard, collection?: AssetCard) {
  const styleFamily = card.resolved.style_family ?? card.style_family ?? collection?.style_family;
  const cameras = card.cameras ?? collection?.cameras ?? [];
  const pov = card.resolved.pov_fit ?? cameras.flatMap((camera) => (cameraIds[camera] ? [cameraIds[camera]!] : []));
  return { styleFamily, pov };
}

/** Repair the old generator's default on explicitly top-down SmallScaleInt packs. */
export function taxonomyCardView(card: ResolvedCard, pack: string): string | undefined {
  const view = card.sprite?.drawn_view;
  if (
    view === 'iso' &&
    pack.startsWith('smallscaleint-') &&
    /(?:^|-)top-?down(?:-|$)/u.test(pack) &&
    card.provenance?.['*']?.tool === 'smallscaleint-layout@0.1'
  )
    return 'topdown';
  return view;
}

/** Assign a newly ingested card using its own facts and permitted collection inheritance. */
export function cardTaxonomy(card: ResolvedCard, pack: string, fallbackSet?: string, collection?: AssetCard) {
  const { styleFamily, pov } = taxonomyCardContext(card, collection);
  return classifyTaxonomy({
    id: card.id,
    pack,
    kind: card.kind ?? '',
    subkind: card.subkind,
    styleFamily,
    set: card.resolved.set ?? fallbackSet,
    pixelArt: card.image?.pixel_art,
    drawnView: taxonomyCardView(card, pack),
    pov,
    genres: card.describe?.genre,
    moods: card.describe?.moods,
    keywords: card.describe?.keywords,
    subjects: card.describe?.objects,
    roles: card.describe?.roles,
    license: card.resolved.license,
  });
}
