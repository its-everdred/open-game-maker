import { Hono } from 'hono';
import { z } from 'zod';
import { requirePrincipal } from '../app/principal.js';
import { HttpError } from '../app/errors.js';
import type { ApiBindings } from '../app/types.js';
import { parseBody, parseQuery } from '../app/validate.js';
import { beginHeldConversation } from '../build-chat/held-start.js';
import { insertChatRow, listSince, markMirror } from '../build-chat/store.js';
import { AdmissionRefused } from '../jobs/admission.js';
import { allowJobCreate } from '../jobs/rate-limit.js';
import { authorizedGame, isCurrentGameEditor } from '../games/authorize.js';

export const prefix = '/api/v1/games';

const bodySchema = z
  .object({
    branchId: z.literal('main'),
    kind: z.enum(['edit', 'repair']),
    idempotencyKey: z.string().min(1).max(200),
    text: z.string().min(1).max(20_000),
    reportId: z.string().min(1).max(200).optional(),
  })
  .strict();
const messagesQuery = z.object({ since: z.coerce.number().int().min(0).default(0) }).strict();
const messageBody = z
  .object({
    id: z.string().regex(/^m_[A-Za-z0-9_-]{1,100}$/),
    text: z
      .string()
      .min(1)
      .max(20_000)
      .refine((text) => text.trim().length > 0),
  })
  .strict();

const routes = new Hono<ApiBindings>()
  .get('/:gameId/conversations', (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    const conversations = deps.sqlite
      .prepare(
        `SELECT id, kind, branch_id AS branchId, phase, created_at AS createdAt, updated_at AS updatedAt
     FROM agent_conversations WHERE game_id = ? AND creator_id = ? ORDER BY created_at DESC LIMIT 100`,
      )
      .all(game.id, principal.userId);
    c.header('Cache-Control', 'private, no-store');
    return c.json({ conversations });
  })
  .get('/:gameId/conversations/:conversationId/messages', (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    const id = c.req.param('conversationId');
    const conversation = deps.sqlite
      .prepare('SELECT id FROM agent_conversations WHERE id = ? AND game_id = ? AND creator_id = ?')
      .get(id, game.id, principal.userId);
    if (!conversation) throw new HttpError(404, 'conversation_not_found');
    const { since } = parseQuery(c, messagesQuery);
    const messages = listSince(deps.sqlite, id, since).map(({ seq, id: messageId, at, actor, kind, text }) => ({
      seq,
      id: messageId,
      at,
      actor,
      kind,
      text,
    }));
    c.header('Cache-Control', 'private, no-store');
    return c.json({ messages });
  })
  .post('/:gameId/conversations/:conversationId/messages', async (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    const id = c.req.param('conversationId');
    const conversation = deps.sqlite
      .prepare(
        'SELECT phase, aiur_conversation_id AS aiurId FROM agent_conversations WHERE id = ? AND game_id = ? AND creator_id = ?',
      )
      .get(id, game.id, principal.userId) as { phase: string; aiurId: string | null } | undefined;
    if (!conversation) throw new HttpError(404, 'conversation_not_found');
    if (conversation.phase !== 'released' || !conversation.aiurId) throw new HttpError(409, 'conversation_not_ready');
    const body = await parseBody(c, messageBody);
    const { row } = insertChatRow(deps.sqlite, {
      id: body.id,
      jobId: id,
      actor: 'creator',
      kind: 'text',
      text: body.text,
      mirrorState: 'pending',
    });
    if (
      !row ||
      row.jobId !== id ||
      row.actor !== 'creator' ||
      row.kind !== 'text' ||
      row.text !== body.text ||
      row.mirrorState === null
    )
      throw new HttpError(409, 'message_id_conflict');
    if (row.mirrorState !== 'sent') {
      const aiur = await deps.aiurClientForGame(game.id);
      const result = await aiur.messageHeldConversation(conversation.aiurId, body.text, body.id);
      if (result.warning === 'outcome_unknown') throw new HttpError(503, 'message_delivery_unknown');
      markMirror(deps.sqlite, body.id, 'sent');
    }
    return c.json({ id: body.id }, 202);
  })
  .post('/:gameId/conversations', async (c) => {
    const principal = requirePrincipal(c, ['user']);
    if (principal.capability !== 'creator') throw new HttpError(403, 'forbidden');
    const deps = c.get('deps');
    if (!allowJobCreate(deps, principal.userId)) throw new HttpError(429, 'rate_limited');
    const body = await parseBody(c, bodySchema);
    try {
      return c.json(await beginHeldConversation(deps, principal, { ...body, gameId: c.req.param('gameId') }), 202);
    } catch (error) {
      if (error instanceof AdmissionRefused) return c.json(error.body, 402);
      throw error;
    }
  });

export default routes;
