import { classifyTaxonomy } from './taxonomy.js';
import type { ResolvedCard } from './types.js';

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
export function cardTaxonomy(card: ResolvedCard, pack: string, fallbackSet?: string) {
  return classifyTaxonomy({
    id: card.id,
    pack,
    kind: card.kind ?? '',
    subkind: card.subkind,
    styleFamily: card.resolved.style_family,
    set: card.resolved.set ?? fallbackSet,
    pixelArt: card.image?.pixel_art,
    drawnView: taxonomyCardView(card, pack),
    pov: card.resolved.pov_fit,
    genres: card.describe?.genre,
    moods: card.describe?.moods,
    keywords: card.describe?.keywords,
    roles: card.describe?.roles,
    license: card.resolved.license,
  });
}
