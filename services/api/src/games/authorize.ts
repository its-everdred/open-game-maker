import type { Context } from 'hono';

import { authorize, type Action } from '@ogm/policy';

import { actorFromPrincipal, requireAuthorization } from '../accounts/families.js';
import { HttpError } from '../app/errors.js';
import { requirePrincipal } from '../app/principal.js';
import type { ApiBindings } from '../app/types.js';
import type { Principal } from '@ogm/contracts';
import {
  findGame,
  findGameForFamily,
  findGameForPlay,
  getGameAccess,
  hasGameAccess,
  requireGameFamilyVisibility,
  type GameRow,
} from './games.js';
import { isReviewAdmin } from './review-admin.js';
import { hasCreatorMembership } from '../artifacts/grants.js';

// Edit rights as they stand now: the owner while still a creator in the game's family, or a creator the owner set to
// Edit (capability is re-resolved from the allow list on every request, and need not come from a family membership).
export function isCurrentGameEditor(
  deps: ApiBindings['Variables']['deps'],
  game: GameRow,
  principal: Extract<Principal, { kind: 'user' }>,
): boolean {
  if (principal.capability !== 'creator') return false;
  if (principal.userId === game.ownerId)
    return principal.familyId === game.familyId && hasCreatorMembership(deps, game.familyId, principal.userId);
  return getGameAccess(deps.db, game.id, principal.userId) === 'edit';
}

// Review reads are visible across families to platform administrators, without granting game editing access.
export function authorizedReviewGame(c: Context<ApiBindings>): GameRow {
  const principal = requirePrincipal(c, ['user']);
  if (principal.platformRole === 'qa' && principal.capability === 'player') throw new HttpError(403, 'forbidden');
  if (principal.platformRole === 'qa' && c.req.method === 'GET') return authorizedGame(c, 'game.edit');
  if (!isReviewAdmin(c.get('deps'), principal)) {
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(c.get('deps'), game, principal)) throw new HttpError(403, 'forbidden');
    return game;
  }
  const gameId = c.req.param('gameId');
  if (!gameId) throw new HttpError(400, 'invalid_request');
  return findGame(c.get('deps').db, gameId);
}

// Cross-game activity is private to the owner and platform review administrators.
export function authorizedActivityGame(c: Context<ApiBindings>): GameRow {
  const game = authorizedReviewGame(c);
  const principal = requirePrincipal(c, ['user']);
  if (
    principal.capability !== 'creator' ||
    (game.ownerId !== principal.userId && !isReviewAdmin(c.get('deps'), principal))
  )
    throw new HttpError(403, 'forbidden');
  return game;
}

// A review verdict is reserved for the game's current editors (owner or Edit access), including after a role change.
export function authorizedCreatorReviewGame(c: Context<ApiBindings>): GameRow {
  const principal = requirePrincipal(c, ['user']);
  const game = authorizedGame(c, 'game.edit');
  if (!isCurrentGameEditor(c.get('deps'), game, principal)) throw new HttpError(403, 'forbidden');
  return game;
}

// The game the caller may act on, checked against the caller's family and per-game grants. Every route that names a
// game in its path reads the row through here, so the family and grant rules live in one place.
export function authorizedGame(c: Context<ApiBindings>, action: Action): GameRow {
  const gameId = c.req.param('gameId');
  if (!gameId) throw new HttpError(400, 'invalid_request');
  return authorizedGameById(c, action, gameId);
}

export function authorizedGameById(c: Context<ApiBindings>, action: Action, gameId: string): GameRow {
  const principal = requirePrincipal(c, ['user']);
  const qaRead = c.req.path.startsWith(`/api/v1/games/${encodeURIComponent(gameId)}/`)
    ? c.req.path.slice(`/api/v1/games/${encodeURIComponent(gameId)}/`.length)
    : '';
  const safeQaRead =
    /^(?:builds|releases|publish-checks|commands|previews(?:\/[^/]+\/design)?|review-rounds|reviews|workers|tickets\/(?:completed|[^/]+\/(?:conversation|detail)))$/u.test(
      qaRead,
    );
  if (principal.platformRole === 'qa' && c.req.method === 'GET' && action === 'game.edit' && safeQaRead) {
    const game = findGame(c.get('deps').db, gameId);
    if (game.delistedAt !== null) throw new HttpError(404, 'game_not_found');
    return game;
  }
  const access = getGameAccess(c.get('deps').db, gameId, principal.userId);
  const game =
    action === 'game.play'
      ? findGameForPlay(c.get('deps').db, gameId, actorFromPrincipal(principal))
      : (action === 'game.edit' || action === 'game.publish') && access === 'edit' && principal.capability === 'creator'
        ? findGame(c.get('deps').db, gameId)
        : findGameForFamily(c.get('deps').db, gameId, principal.familyId);
  requireGameFamilyVisibility(game, principal.familyId);
  requireAuthorization(
    authorize(actorFromPrincipal(principal), action, {
      familyId: game.familyId,
      ownerId: game.ownerId,
      visibility: game.visibility,
      releaseState: game.releaseState,
      granted: hasGameAccess(c.get('deps').db, game.id, principal.userId, principal.capability),
      gameAccess: access,
    }),
  );
  return game;
}
