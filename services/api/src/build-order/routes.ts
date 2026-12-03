import { Hono } from 'hono';
import { AiurHttpError, type AiurBuildOrderClient } from '@ogm/aiur-client';

import type { ApiBindings } from '../app/types.js';
import { HttpError } from '../app/errors.js';
import { requirePrincipal } from '../app/principal.js';
import { authorizedReviewGame } from '../games/authorize.js';
import { isReviewAdmin } from '../games/review-admin.js';
import { gameBuildOrderTickets, requireGameBuildOrder } from './scope.js';

export const prefix = '/api/v1';
const routes = new Hono<ApiBindings>();

routes.get('/games/:gameId/build-order', async (c) => {
  const principal = requirePrincipal(c, ['user']);
  if (principal.capability !== 'creator' || principal.platformRole === 'qa') throw new HttpError(403, 'forbidden');
  const game = authorizedReviewGame(c);
  const deps = c.get('deps');
  if (game.ownerId !== principal.userId && !isReviewAdmin(deps, principal)) throw new HttpError(403, 'forbidden');
  const tickets = await gameBuildOrderTickets(deps, game);
  const features = [
    ...new Set(
      tickets.flatMap((ticket) =>
        ticket.labels
          .filter((label) => /^feature:[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(label))
          .map((label) => label.slice('feature:'.length)),
      ),
    ),
  ].sort();
  c.header('Cache-Control', 'no-store');
  return c.json({ features });
});

routes.get('/games/:gameId/build-order/:feature', async (c) => {
  const principal = requirePrincipal(c, ['user']);
  if (principal.capability !== 'creator' || principal.platformRole === 'qa') throw new HttpError(403, 'forbidden');
  const game = authorizedReviewGame(c);
  if (game.ownerId !== principal.userId && !isReviewAdmin(c.get('deps'), principal))
    throw new HttpError(403, 'forbidden');
  const feature = c.req.param('feature');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(feature)) throw new HttpError(404, 'build_order_not_found');
  const deps = c.get('deps');
  const tickets = await gameBuildOrderTickets(deps, game);
  const allowed = new Set(tickets.map((ticket) => ticket.ticket));
  const client = await deps.aiurClientForGame(game.id);
  const scoped = client as typeof client & Partial<AiurBuildOrderClient>;
  if (!scoped.scopedBuildOrder) throw new HttpError(503, 'build_order_unavailable');
  const document = await scoped
    .scopedBuildOrder(principal.userId, { kind: 'feature', key: feature }, c.req.raw.signal)
    .catch((error: unknown) => {
      if (error instanceof AiurHttpError && error.status === 404) throw new HttpError(404, 'build_order_not_found');
      throw new HttpError(503, 'build_order_unavailable');
    });
  requireGameBuildOrder(document, feature, (ticket) => allowed.has(ticket));
  c.header('Cache-Control', 'no-store');
  return c.json(document);
});

export default routes;
