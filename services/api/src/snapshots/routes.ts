import { Hono } from 'hono';

import { CreatePlaySnapshotSchema, PlaySnapshotIdSchema, SNAPSHOTS_ROUTE } from '@ogm/contracts';
import { authorize } from '@ogm/policy';

import { actorFromPrincipal, requireAuthorization } from '../accounts/actor.js';
import { HttpError } from '../app/errors.js';
import { requirePrincipal } from '../app/principal.js';
import { readBoundedBody } from '../app/read-body.js';
import type { ApiBindings } from '../app/types.js';
import { findVisibleGame, getGameAccess, hasGameGrant } from '../games/games.js';
import { SnapshotNotFound, createPlaySnapshot, getPlaySnapshot } from './store.js';

export const prefix = '/api/v1';

/** A save write's cap, plus room for the JSON envelope and a thumbnail. */
const MAX_SNAPSHOT_BYTES = 640 * 1024;

type Context = Parameters<typeof requirePrincipal>[0];

/** Anyone who may play the game may keep or open a moment of it, as with saves. */
function playableGame(c: Context): { userId: string; gameId: string } {
  const principal = requirePrincipal(c, ['user']);
  const db = c.get('deps').db;
  const game = findVisibleGame(db, c.req.param('gameId') ?? '', actorFromPrincipal(principal));
  requireAuthorization(
    authorize(actorFromPrincipal(principal), 'game.play', {
      ownerId: game.ownerId,
      visibility: game.visibility,
      releaseState: game.releaseState,
      granted: hasGameGrant(db, game.id, principal.userId),
      gameAccess: getGameAccess(db, game.id, principal.userId),
    }),
  );
  return { userId: principal.userId, gameId: game.id };
}

const snapshots = new Hono<ApiBindings>();

snapshots.post('/', async (c) => {
  const { userId, gameId } = playableGame(c);
  if (Number(c.req.header('content-length') ?? '0') > MAX_SNAPSHOT_BYTES) {
    throw new HttpError(413, 'snapshot_too_large');
  }
  const bytes = await readBoundedBody(c.req.raw, MAX_SNAPSHOT_BYTES, 'snapshot_too_large');
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  const body = CreatePlaySnapshotSchema.safeParse(raw);
  if (!body.success) {
    throw new HttpError(
      400,
      'invalid_request',
      undefined,
      body.error.issues.map(({ code, path, message }) => ({ code, path, message })),
    );
  }
  return c.json(createPlaySnapshot(c.get('deps').sqlite, { ...body.data, gameId, authorId: userId }), 201);
});

snapshots.get('/:snapshotId', (c) => {
  const { gameId } = playableGame(c);
  const snapshotId = PlaySnapshotIdSchema.safeParse(c.req.param('snapshotId'));
  if (!snapshotId.success) throw new HttpError(404, 'snapshot_not_found');
  try {
    return c.json(getPlaySnapshot(c.get('deps').sqlite, gameId, snapshotId.data));
  } catch (error) {
    if (error instanceof SnapshotNotFound) throw new HttpError(404, 'snapshot_not_found');
    throw error;
  }
});

const routes = new Hono<ApiBindings>();
routes.route(SNAPSHOTS_ROUTE, snapshots);

export default routes;
