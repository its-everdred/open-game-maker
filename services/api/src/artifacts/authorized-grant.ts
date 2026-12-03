import { and, eq } from 'drizzle-orm';
import { schema } from '@ogm/db';
import { authorize } from '@ogm/policy';
import { buildDir, isComplete } from '@ogm/games-host/layout';
import type { Principal } from '@ogm/contracts';
import type { AppDeps } from '../app/types.js';
import { actorFromPrincipal } from '../accounts/families.js';
import { getGameAccess, hasGameAccess } from '../games/games.js';
import { canAccessDraft, issueGrant } from './grants.js';
import { currentPublishedBuild, publishedBuilds } from './published.js';

export async function authorizedGrant(
  deps: AppDeps,
  principal: Principal,
  gameId: string,
  buildId: string,
  headers: Headers,
): Promise<string | null> {
  const access = await authorizedBuildAccess(deps, principal, gameId, buildId);
  if (!access || principal.kind !== 'user') return null;
  return issueGrant(deps, gameId, buildId, principal.userId, headers, access === 'owner' ? undefined : 'player');
}

export async function authorizedBuildAccess(
  deps: AppDeps,
  principal: Principal,
  gameId: string,
  buildId: string,
): Promise<'owner' | 'player' | null> {
  if (principal.kind !== 'user') return null;
  const game = deps.db.select().from(schema.games).where(eq(schema.games.id, gameId)).get();
  const build = deps.db
    .select()
    .from(schema.builds)
    .where(
      and(
        eq(schema.builds.id, buildId),
        eq(schema.builds.gameId, gameId),
        eq(schema.builds.status, 'tested'),
        eq(schema.builds.artifact, 'present'),
      ),
    )
    .get();
  if (!game || !build || !(await isComplete(buildDir(deps.config.gamesRoot, game.id, build.id)))) return null;
  const owner = canAccessDraft(deps, game, principal);
  const released =
    currentPublishedBuild(deps, game.id) === build.id ||
    publishedBuilds(deps).some((item) => item.game_id === game.id && item.build_id === build.id);
  const canPlay =
    !!released &&
    authorize(actorFromPrincipal(principal), 'game.play', {
      familyId: game.familyId,
      ownerId: game.ownerId,
      visibility: game.visibility,
      releaseState: game.releaseState,
      granted: hasGameAccess(deps.db, game.id, principal.userId, principal.capability),
      gameAccess: getGameAccess(deps.db, game.id, principal.userId),
    }).ok;
  return owner ? 'owner' : canPlay ? 'player' : null;
}
