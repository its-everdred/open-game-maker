import { Hono } from 'hono';
import { z } from 'zod';
import { Id, MAX_CHAT_ATTACHMENTS } from '@ogm/contracts';
import { requirePrincipal } from '../app/principal.js';
import { HttpError } from '../app/errors.js';
import { readBoundedBody } from '../app/read-body.js';
import type { ApiBindings, AppDeps } from '../app/types.js';
import { parseBody, parseQuery } from '../app/validate.js';
import { beginHeldConversation } from '../build-chat/held-start.js';
import { syncHeldThread } from '../build-chat/held-thread.js';
import { sendHeldMessage, startHeldOutbox } from '../build-chat/held-outbox.js';
import { canUseHeldConversation } from '../build-chat/held-access.js';
import { getChatRow, insertChatRow, listSince, markMirror } from '../build-chat/store.js';
import {
  attachmentLimit,
  attachmentType,
  claimAttachments,
  displayName,
  messageAttachments,
  storeAttachment,
  toChatAttachment,
} from '../build-chat/attachments.js';
import { createRateLimiter } from '../auth/rate-limit.js';
import { AdmissionRefused } from '../jobs/admission.js';
import { allowJobCreate } from '../jobs/rate-limit.js';
import { authorizedGame, isCurrentGameEditor } from '../games/authorize.js';

export const prefix = '/api/v1/games';
const uploadLimits = new WeakMap<AppDeps, ReturnType<typeof createRateLimiter>>();
const messageLimits = new WeakMap<AppDeps, ReturnType<typeof createRateLimiter>>();
export function setup(deps: AppDeps): void {
  if (!uploadLimits.has(deps)) uploadLimits.set(deps, createRateLimiter(20, 60_000));
  if (!messageLimits.has(deps)) messageLimits.set(deps, createRateLimiter(30, 60_000));
  startHeldOutbox(deps);
}

const bodySchema = z
  .object({
    branchId: z.literal('main'),
    kind: z.enum(['edit', 'repair']),
    idempotencyKey: z.string().min(1).max(200),
    text: z.string().min(1).max(8_000),
    reportId: z.string().min(1).max(200).optional(),
  })
  .strict();
const messagesQuery = z
  .object({ since: z.coerce.number().int().min(0).default(0), sync: z.enum(['true', 'false']).default('true') })
  .strict();
const messageBody = z
  .object({
    id: z.string().regex(/^m_[0-9a-f-]{36}$/),
    text: z.string().max(8_000).default(''),
    attachments: z.array(Id).max(MAX_CHAT_ATTACHMENTS).default([]),
  })
  .strict()
  .refine((body) => body.text.trim().length > 0 || body.attachments.length > 0);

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
  .get('/:gameId/conversations/:conversationId/messages', async (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    const id = c.req.param('conversationId');
    const conversation = deps.sqlite
      .prepare('SELECT aiur_ticket AS ticket FROM agent_conversations WHERE id = ? AND game_id = ? AND creator_id = ?')
      .get(id, game.id, principal.userId) as { ticket: string | null } | undefined;
    if (!conversation) throw new HttpError(404, 'conversation_not_found');
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    const { since, sync: shouldSync } = parseQuery(c, messagesQuery);
    let sync = 'current';
    if (conversation.ticket && shouldSync === 'true') {
      try {
        await syncHeldThread(deps.sqlite, await deps.aiurClientForGame(game.id), id, conversation.ticket, () =>
          canUseHeldConversation(deps, id, game.id, principal.userId),
        );
      } catch {
        sync = 'unavailable';
      }
    }
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    const rows = listSince(deps.sqlite, id, since);
    const messages = rows
      .filter((row) => row.aiurTopic !== 'held-thread-cursor')
      .map(({ seq, id: messageId, at, actor, kind, text }) => ({
        seq,
        id: messageId,
        at,
        actor,
        kind,
        text,
        attachments: messageAttachments(deps.sqlite, messageId).map(toChatAttachment),
      }));
    c.header('Cache-Control', 'private, no-store');
    return c.json({ messages, nextSince: rows.at(-1)?.seq ?? since, sync });
  })
  .post('/:gameId/conversations/:conversationId/attachments', async (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    const id = c.req.param('conversationId');
    const exists = deps.sqlite
      .prepare('SELECT 1 FROM agent_conversations WHERE id = ? AND game_id = ? AND creator_id = ? AND phase = ?')
      .get(id, game.id, principal.userId, 'released');
    if (!exists) throw new HttpError(404, 'conversation_not_found');
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    if (!uploadLimits.get(deps)?.(principal.userId)) throw new HttpError(429, 'rate_limited');
    const type = attachmentType(c.req.header('content-type'));
    const limit = attachmentLimit(type);
    const length = c.req.header('content-length');
    if (length !== undefined && (!/^[0-9]+$/.test(length) || Number(length) > limit))
      throw new HttpError(413, 'attachment_too_large');
    const bytes = await readBoundedBody(c.req.raw, limit, 'attachment_too_large');
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    if (!bytes.length) throw new HttpError(400, 'empty_attachment');
    const attachment = await storeAttachment(deps.sqlite, deps.blobStore, {
      jobId: id,
      creatorId: principal.userId,
      type,
      name: displayName(c.req.header('x-file-name'), type === 'image' ? 'image' : 'file'),
      bytes,
    });
    return c.json(toChatAttachment(attachment), 201);
  })
  .post('/:gameId/conversations/:conversationId/resume', async (c) => {
    const principal = requirePrincipal(c, ['user']);
    const deps = c.get('deps');
    const game = authorizedGame(c, 'game.edit');
    if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
    if (!allowJobCreate(deps, principal.userId)) throw new HttpError(429, 'rate_limited');
    const row = deps.sqlite
      .prepare(
        `SELECT branch_id AS branchId, kind, idempotency_key AS idempotencyKey,
      report_id AS reportId, message_id AS messageId FROM agent_conversations
      WHERE id = ? AND game_id = ? AND creator_id = ?`,
      )
      .get(c.req.param('conversationId'), game.id, principal.userId) as
      | {
          branchId: string;
          kind: 'edit' | 'repair';
          idempotencyKey: string;
          reportId: string | null;
          messageId: string;
        }
      | undefined;
    if (!row) throw new HttpError(404, 'conversation_not_found');
    const opening = getChatRow(deps.sqlite, row.messageId);
    if (!opening || opening.jobId !== c.req.param('conversationId') || !opening.text)
      throw new HttpError(409, 'conversation_not_ready');
    try {
      return c.json(
        await beginHeldConversation(deps, principal, {
          gameId: game.id,
          branchId: row.branchId,
          kind: row.kind,
          idempotencyKey: row.idempotencyKey,
          text: opening.text,
          ...(row.reportId ? { reportId: row.reportId } : {}),
        }),
        202,
      );
    } catch (error) {
      if (error instanceof AdmissionRefused) return c.json(error.body, 402);
      throw error;
    }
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
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    if (conversation.phase !== 'released' || !conversation.aiurId) throw new HttpError(409, 'conversation_not_ready');
    if (!messageLimits.get(deps)?.(principal.userId)) throw new HttpError(429, 'rate_limited');
    const body = await parseBody(c, messageBody);
    if (!canUseHeldConversation(deps, id, game.id, principal.userId)) throw new HttpError(403, 'forbidden');
    const row = deps.sqlite
      .transaction(() => {
        const existing = getChatRow(deps.sqlite, body.id);
        if (existing) return existing;
        claimAttachments(deps.sqlite, {
          ids: body.attachments,
          jobId: id,
          creatorId: principal.userId,
          messageId: body.id,
        });
        return insertChatRow(deps.sqlite, {
          id: body.id,
          jobId: id,
          actor: 'creator',
          kind: 'text',
          text: body.text,
          mirrorState: 'pending',
        }).row;
      })
      .immediate();
    if (
      !row ||
      row.jobId !== id ||
      row.actor !== 'creator' ||
      row.kind !== 'text' ||
      row.text !== body.text ||
      row.mirrorState === null ||
      JSON.stringify(
        messageAttachments(deps.sqlite, body.id)
          .map((item) => item.id)
          .sort(),
      ) !== JSON.stringify([...body.attachments].sort())
    )
      throw new HttpError(409, 'message_id_conflict');
    if (row.mirrorState !== 'sent') {
      const earlier = deps.sqlite
        .prepare("SELECT 1 FROM build_chat_messages WHERE job_id = ? AND mirror_state = 'pending' AND seq < ? LIMIT 1")
        .get(id, row.seq);
      if (earlier) return c.json({ id: body.id, status: 'queued' }, 202);
      const aiur = await deps.aiurClientForGame(game.id);
      const sent = await sendHeldMessage(deps, aiur, {
        id: body.id,
        conversationId: id,
        gameId: game.id,
        creatorId: principal.userId,
        aiurId: conversation.aiurId,
        text: body.text,
      });
      if (!sent) throw new HttpError(503, 'message_delivery_unknown');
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
