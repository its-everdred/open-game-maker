import { stat } from 'node:fs/promises';
import { schema } from '@ogm/db';
import type { Principal } from '@ogm/contracts';
import { buildDir, isComplete, resolveFile } from '@ogm/games-host/layout';
import { authorize } from '@ogm/policy';
import { eq } from 'drizzle-orm';

import { actorFromPrincipal } from '../accounts/actor.js';
import type { AppDeps } from '../app/types.js';
import type { MediaFile } from '../catalog/byte-range.js';
import { getGameAccess, hasGameGrant } from '../games/games.js';
import { gameMedia } from '../games/media.js';
import { mainTrailer } from '../games/main-trailer.js';
import { cardTrailerUrl } from '../games/public-card.js';

/** An early-access player may read the selected trailer, without receiving a grant for its build. */
export async function authorizedCardTrailer(
  deps: AppDeps,
  principal: Principal,
  gameId: string,
  buildId: string,
): Promise<MediaFile | null> {
  if (principal.kind !== 'user') return null;
  const game = deps.db.select().from(schema.games).where(eq(schema.games.id, gameId)).get();
  if (!game || game.delistedAt !== null || game.releaseState !== 'coming_soon') return null;
  const canPlay = authorize(actorFromPrincipal(principal), 'game.play', {
    ownerId: game.ownerId,
    visibility: game.visibility,
    releaseState: game.releaseState,
    granted: hasGameGrant(deps.db, gameId, principal.userId),
    gameAccess: getGameAccess(deps.db, gameId, principal.userId),
  }).ok;
  if (!canPlay) return null;
  const media = (await gameMedia(deps, [gameId])).get(gameId);
  const requested = `/api/v1/artifacts/media/d/${encodeURIComponent(gameId)}/${encodeURIComponent(buildId)}/media/trailer-landscape.mp4`;
  const cardUrl = cardTrailerUrl(deps, gameId, media);
  if (cardUrl !== requested) {
    if (cardUrl) return null;
    const main = await mainTrailer(deps, gameId);
    return main?.url === requested ? main.file : null;
  }
  try {
    const directory = buildDir(deps.config.gamesRoot, gameId, buildId);
    if (!(await isComplete(directory))) return null;
    const path = await resolveFile(directory, 'media/trailer-landscape.mp4');
    if (!path) return null;
    const info = await stat(path);
    return info.isFile() ? { path, bytes: info.size, mime: 'video/mp4' } : null;
  } catch {
    return null;
  }
}
