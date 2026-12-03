import { Hono } from 'hono';
import { artifactBlobIndex, buildDir, isComplete } from '@ogm/games-host/layout';
import type { ApiBindings, AppDeps } from '../app/types.js';
import type { Principal } from '@ogm/contracts';
import { validGrant, validPreview } from './grants.js';
import { mediaProxy } from './media-proxy.js';
import { authorizedBuildAccess, authorizedGrant } from './authorized-grant.js';

export const prefix = '/api/v1/artifacts';

async function allows(deps: AppDeps, body: unknown, user: Extract<Principal, { kind: 'user' }>): Promise<boolean> {
  if (!body || typeof body !== 'object') return false;
  const request = body as { gameId?: unknown; buildId?: unknown; blob?: unknown; grant?: unknown; preview?: unknown };
  if (typeof request.gameId === 'string' && typeof request.buildId === 'string' && typeof request.grant === 'string') {
    return (
      (await validGrant(deps, request.grant, request.gameId, request.buildId, user.userId)) &&
      (await isComplete(buildDir(deps.config.gamesRoot, request.gameId, request.buildId)))
    );
  }
  if (typeof request.gameId === 'string' && typeof request.buildId === 'string' && request.blob === undefined) {
    return !!(await authorizedBuildAccess(deps, user, request.gameId, request.buildId));
  }
  if (typeof request.blob !== 'string' || !/^[0-9a-f]{64}\.[a-z0-9]{1,12}$/u.test(request.blob)) return false;
  const blob = request.blob;
  const builds = deps.sqlite
    .prepare("SELECT game_id, id AS build_id FROM builds WHERE status = 'tested' AND artifact = 'present'")
    .all() as { game_id: string; build_id: string }[];
  for (const build of builds) {
    const directory = buildDir(deps.config.gamesRoot, build.game_id, build.build_id);
    if (!(await isComplete(directory))) continue;
    if (
      (await artifactBlobIndex(directory, build.game_id, build.build_id)).names.has(blob) &&
      (await authorizedBuildAccess(deps, user, build.game_id, build.build_id))
    )
      return true;
  }
  return false;
}

export default new Hono<ApiBindings>()
  .on(['GET', 'HEAD'], '/media/*', mediaProxy)
  .post('/authorize', async (c) => {
    const user = c.get('principal');
    if (user.kind !== 'user' || !c.req.header('cookie'))
      return c.json({ allowed: false }, 200, { 'Cache-Control': 'no-store' });
    const body = await c.req.json().catch(() => null);
    if (body && typeof body === 'object' && typeof body.gameId === 'string' && typeof body.preview === 'string') {
      const previewAccessId = await validPreview(c.get('deps'), body.gameId, body.preview, user.userId).catch(
        () => null,
      );
      return c.json({ allowed: !!previewAccessId, ...(previewAccessId ? { previewAccessId } : {}) }, 200, {
        'Cache-Control': 'no-store',
      });
    }
    const allowed = await allows(c.get('deps'), body, user).catch(() => false);
    return c.json({ allowed }, 200, { 'Cache-Control': 'no-store' });
  })
  .post('/grant', async (c) => {
    const principal = c.get('principal');
    const body = (await c.req.json().catch(() => null)) as { gameId?: unknown; buildId?: unknown } | null;
    if (principal.kind !== 'user' || typeof body?.gameId !== 'string' || typeof body.buildId !== 'string')
      return c.notFound();
    const deps = c.get('deps');
    const token = await authorizedGrant(deps, principal, body.gameId, body.buildId, c.req.raw.headers);
    if (!token) return c.notFound();
    return c.json(
      {
        grant: token,
        url: `${deps.config.gamesOrigin.replace(/\/$/u, '')}/d/${body.gameId}/${body.buildId}/${token}/`,
      },
      200,
      { 'Cache-Control': 'no-store' },
    );
  });
