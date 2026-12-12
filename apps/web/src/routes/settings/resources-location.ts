import type { Location } from 'react-router';

export const SETTINGS_RESOURCES_PATH = '/settings/energy';
export const GAMES_RESOURCES_PATH = `${SETTINGS_RESOURCES_PATH}?from=games`;
export const EDITOR_RESOURCES_SEGMENT = 'resources';
export const EDITOR_RESOURCES_MATCH = `/g/:gameId/${EDITOR_RESOURCES_SEGMENT}`;

export function editorResourcesLocation(gameId: string, search: string) {
  const editor = `/g/${encodeURIComponent(gameId)}`;
  const params = new URLSearchParams(search);
  params.set('mode', 'edit');
  return { page: `${editor}/${EDITOR_RESOURCES_SEGMENT}?${params}`, back: `${editor}?${params}` };
}

export function resourcesOrigin({ pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  return { resourcesFrom: `${pathname}${search}${hash}` };
}

export function resourcesBack(state: unknown, fallback: string): string | -1 {
  const from = (state as ReturnType<typeof resourcesOrigin> | null)?.resourcesFrom;
  if (typeof from !== 'string' || from.split(/[?#]/u, 1)[0] !== fallback.split(/[?#]/u, 1)[0]) return fallback;
  // In-app links push Resources above the opener. Forward navigation retains the same opener.
  return -1;
}
