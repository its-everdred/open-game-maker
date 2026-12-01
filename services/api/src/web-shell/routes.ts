import { Hono } from 'hono';
import { isReservedGameSlug } from '@ogm/contracts';

import type { ApiBindings } from '../app/types.js';
import { playerCatalogue } from '../games/player-catalogue.js';
import { getGameAccess } from '../games/games.js';
import { findGameBySlugOrId } from '../games/slug.js';

// These paths are also guarded by the client router; the server must reject a direct Player navigation first.
function creatorPage(path: string, query: URLSearchParams): boolean {
  return (
    /^\/new\/?$/iu.test(path) ||
    /^\/admin(?:\/.*)?$/iu.test(path) ||
    /^\/live\/[^/]+\/[^/]+\/?$/iu.test(path) ||
    (/^\/g\/[^/]+\/?$/iu.test(path) && query.get('mode') === 'edit') ||
    /^\/g\/showcase\/[^/]+\/?$/iu.test(path) ||
    /^\/game\/[^/]+\/review\/[^/]+\/?$/iu.test(path) ||
    /^\/[^/]+\/(?:edit|review)(?:\/.*)?$/iu.test(path) ||
    /^\/g\/[^/]+\/(?:versions|releases|merge)(?:\/.*)?$/iu.test(path)
  );
}

const routes = new Hono<ApiBindings>().get('/*', async (c) => {
  let path: string;
  try {
    path = decodeURI(new URL(c.req.url).pathname.replace(/^\/api\/v1\/web-shell/u, ''));
  } catch {
    return c.text('Bad Request', 400, { 'Cache-Control': 'no-store' });
  }
  const principal = c.get('principal');
  if (principal.kind === 'user' && principal.capability === 'player') {
    const gamePath = /^\/g\/([^/]+)(?:\/|$)/iu.exec(path);
    const directGame = gamePath ? findGameBySlugOrId(c.get('deps').db, gamePath[1]!) : null;
    const alias = /^\/(?:play\/([^/]+)|([^/]+)(?:\/play)?)\/?$/iu.exec(path);
    const ref = alias?.[1] ?? alias?.[2];
    const game =
      ref && (alias?.[1] || !isReservedGameSlug(ref.toLowerCase())) ? findGameBySlugOrId(c.get('deps').db, ref) : null;
    const allowed = playerCatalogue(c.get('deps').db);
    if (
      creatorPage(path, new URL(c.req.url).searchParams) ||
      (gamePath && !allowed.includes(gamePath[1]!)) ||
      (game && !allowed.includes(game.id)) ||
      [game, directGame].some(
        (candidate) =>
          candidate &&
          candidate.ownerId !== principal.userId &&
          getGameAccess(c.get('deps').db, candidate.id, principal.userId) === 'hide',
      )
    ) {
      return c.text('Forbidden', 403, { 'Cache-Control': 'no-store', Vary: 'Cookie' });
    }
  }
  try {
    const url = new URL('/', c.get('deps').config.appOrigin);
    const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
    if (!response.ok) return c.text('Application unavailable', 503, { 'Cache-Control': 'no-store' });
    return new Response(response.body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Cookie' },
    });
  } catch {
    return c.text('Application unavailable', 503, { 'Cache-Control': 'no-store' });
  }
});

export default routes;
