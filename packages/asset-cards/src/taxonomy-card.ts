import { classifyTaxonomy } from './taxonomy.js';
import type { ResolvedCard } from './types.js';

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
    drawnView: card.sprite?.drawn_view,
    pov: card.resolved.pov_fit,
    genres: card.describe?.genre,
    moods: card.describe?.moods,
    roles: card.describe?.roles,
    license: card.resolved.license,
  });
}
