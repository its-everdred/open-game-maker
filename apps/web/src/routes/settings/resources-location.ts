import type { Location } from 'react-router';

export const SETTINGS_RESOURCES_PATH = '/settings/energy';
export const GAMES_RESOURCES_PATH = `${SETTINGS_RESOURCES_PATH}?from=games`;

export function editorResourcesPath(gameId: string) {
  return `${SETTINGS_RESOURCES_PATH}?${new URLSearchParams({ game: gameId })}`;
}

export function resourcesOrigin({ pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  return { resourcesFrom: `${pathname}${search}${hash}` };
}

export function resourcesBack(state: unknown, fallback: string, pushed: boolean): string | -1 {
  const from = (state as ReturnType<typeof resourcesOrigin> | null)?.resourcesFrom;
  if (typeof from !== 'string' || from.split(/[?#]/u, 1)[0] !== fallback.split(/[?#]/u, 1)[0]) return fallback;
  // The in-app link pushed Resources above its opener. A reload may retain the opener without a live push.
  return pushed ? -1 : from;
}
