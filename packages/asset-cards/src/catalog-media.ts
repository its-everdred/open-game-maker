import type { ResolvedCard } from './types.js';

/** Named media slots; URLs are issued by the catalogue API and never expose disk paths. */
export type CatalogMediaRole = 'thumb' | 'sheet' | 'waveform' | 'clip' | 'specimen' | 'diorama' | 'loop' | 'source';
export type CatalogMedia = Partial<Record<CatalogMediaRole, string>>;

const PREVIEW_ROLES = ['thumb', 'sheet', 'waveform', 'clip', 'specimen', 'diorama', 'loop'] as const;

/** Construct API references only for media named by a card; absence means no preview is available. */
export function catalogMedia(card: ResolvedCard, prefix = '/api/catalog'): CatalogMedia {
  return catalogMediaRefs(
    card.id,
    card.resolved.rights.uses.length ? (card.previews ?? {}) : {},
    card.resolved.rights.uses.includes('in-game') && !!card.source?.files.some((file) => file.role === 'primary'),
    prefix,
  );
}

export function catalogMediaRefs(
  id: string,
  previews: Partial<Record<Exclude<CatalogMediaRole, 'source'>, string>>,
  hasSource: boolean,
  prefix = '/api/catalog',
): CatalogMedia {
  const result: CatalogMedia = {};
  const base = `${prefix}/assets/${encodeURIComponent(id)}/media/`;
  // join copies into one flat string; a template literal keeps a tree of concatenation nodes alive per URL (#2133).
  const url = (role: CatalogMediaRole) => [base, role].join('');
  for (const role of PREVIEW_ROLES) if (previews[role]) result[role] = url(role);
  if (hasSource) result.source = url('source');
  return result;
}
