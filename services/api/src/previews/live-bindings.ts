import type { AppDeps } from '../app/types.js';
import { artifactEpoch } from '../artifacts/session-grants.js';
import type { GameRow } from '../games/games.js';

type Binding = { accessId: string; expiresAt: number; userEpoch: string; gameEpoch: string; scope: string };
const stores = new WeakMap<AppDeps, Map<string, Binding>>();
const MAX_BINDINGS = 1024;
const TTL_MS = 60 * 60 * 1000;

const key = (userId: string, gameId: string, ticket: string, version: string) =>
  JSON.stringify([userId, gameId, ticket, version]);
const scope = (game: GameRow) => JSON.stringify([game.slug, game.githubOwner, game.githubRepo, game.githubPath]);

/** Keep internal live capabilities on the API host, never in browser responses. */
export function rememberLiveBinding(
  deps: AppDeps,
  userId: string,
  gameId: string,
  ticket: string,
  version: string,
  accessId: string,
  game: GameRow,
): void {
  let store = stores.get(deps);
  if (!store) stores.set(deps, (store = new Map()));
  const id = key(userId, gameId, ticket, version);
  store.delete(id);
  if (store.size >= MAX_BINDINGS) store.delete(store.keys().next().value!);
  store.set(id, {
    accessId,
    expiresAt: Date.now() + TTL_MS,
    userEpoch: artifactEpoch(deps.db, 'user', userId),
    gameEpoch: artifactEpoch(deps.db, 'game', gameId),
    scope: scope(game),
  });
}

export function findLiveBinding(
  deps: AppDeps,
  userId: string,
  gameId: string,
  ticket: string,
  version: string,
  game: GameRow,
): string | null {
  const store = stores.get(deps);
  const id = key(userId, gameId, ticket, version);
  const binding = store?.get(id);
  if (!binding) return null;
  if (
    binding.expiresAt <= Date.now() ||
    binding.userEpoch !== artifactEpoch(deps.db, 'user', userId) ||
    binding.gameEpoch !== artifactEpoch(deps.db, 'game', gameId) ||
    binding.scope !== scope(game)
  ) {
    store!.delete(id);
    return null;
  }
  return binding.accessId;
}
