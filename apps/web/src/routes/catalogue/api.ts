import { ApiError } from '../../lib/api/client';

async function catalogRequest<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/catalog${path}`, { credentials: 'include', signal });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    /* Preserve non-JSON error responses. */
  }
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}

export type Asset = {
  id: string;
  title: string;
  kind: string | null;
  pack: { id: string; title: string };
  license: string;
  rights: { uses: string[]; attribution: string | null };
  aiGenerated: boolean;
  usedIn: { game: string }[];
  previews: { thumb?: string; specimen?: string; diorama?: string; sheet?: string };
};
export type Facets = Record<string, Record<string, number>>;
export type Page = { assets: Asset[]; facets: Facets; nextCursor: string | null };
export type Filters = { q: string; kind: string; style: string; pack: string; license: string; rights: string };

export function cataloguePage(filters: Filters, cursor?: string | null, signal?: AbortSignal): Promise<Page> {
  const params = new URLSearchParams({ use: 'all', limit: '48' });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (cursor) params.set('cursor', cursor);
  return catalogRequest<Page>(`/assets?${params}`, signal);
}

export function cataloguePacks(signal?: AbortSignal): Promise<{ packs: { id: string; title: string }[] }> {
  return catalogRequest('/packs', signal);
}

export function previewUrl(asset: Asset): string | undefined {
  const path = asset.previews.thumb ?? asset.previews.specimen ?? asset.previews.diorama ?? asset.previews.sheet;
  return path?.startsWith('/api/catalog/') ? path : undefined;
}
