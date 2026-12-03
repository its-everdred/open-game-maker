import { createHmac } from 'node:crypto';
import type { BlobHash } from '@ogm/blob-store';
import { Hono, type Context } from 'hono';
import type { ApiBindings, AppDeps } from '../app/types.js';
import { getChatRow, listSince } from '../build-chat/store.js';
import { readBlob } from '../build-chat/attachments.js';
import { signContextToken, verifyContextToken } from '../new-game/token.js';
import { maySendReportToConversation } from '../reports/conversation-access.js';

export const prefix = '/internal/agent-conversations';

// Domain separation keeps these grants distinct from New Game context grants.
function tokenSecret(deps: AppDeps): string {
  return createHmac('sha256', deps.config.jobTokenSecret).update('ogm.held-conversation.context.v1').digest('hex');
}

export function heldContextToken(deps: AppDeps, conversationId: string, gameId: string): string {
  return signContextToken({ request: conversationId, game: gameId }, tokenSecret(deps)).token;
}

type ConversationRow = {
  id: string;
  gameId: string;
  branchId: string;
  kind: string;
  reportId: string | null;
  messageId: string;
  creatorId: string;
};
type ReportRow = {
  id: string;
  gameId: string;
  approval: string | null;
  reporterId: string;
  reporterType: string | null;
  buildHash: string;
  releaseId: string | null;
  text: string | null;
  errorJson: string | null;
  bundleKey: string | null;
  screenshot: string | null;
};

function authorizedContext(
  c: Context<ApiBindings>,
): { conversation: ConversationRow; report: ReportRow | null } | Response {
  const deps = c.get('deps');
  const match = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '');
  const claims = match ? verifyContextToken(match[1]!, tokenSecret(deps)) : null;
  if (!claims) return c.json({ error: 'unauthenticated' }, 401);
  const id = c.req.param('id');
  if (claims.request !== id) return c.json({ error: 'forbidden' }, 403);
  const conversation = deps.sqlite
    .prepare(
      `SELECT id, game_id AS gameId, creator_id AS creatorId, branch_id AS branchId, kind, report_id AS reportId, message_id AS messageId FROM agent_conversations WHERE id = ?`,
    )
    .get(id) as ConversationRow | undefined;
  if (!conversation) return c.json({ error: 'not_found' }, 404);
  if (claims.game !== conversation.gameId) return c.json({ error: 'forbidden' }, 403);
  const report = conversation.reportId
    ? (deps.sqlite
        .prepare(
          `SELECT id, game_id AS gameId, approval, reporter_id AS reporterId, reporter_type AS reporterType, build_hash AS buildHash, release_id AS releaseId, text, error_json AS errorJson, bundle_key AS bundleKey, screenshot FROM reports WHERE id = ?`,
        )
        .get(conversation.reportId) as ReportRow | undefined)
    : null;
  if (
    conversation.reportId &&
    (!report || report.gameId !== conversation.gameId || !maySendReportToConversation(report, conversation.creatorId))
  )
    return c.json({ error: 'not_found' }, 404);
  return { conversation, report: report ?? null };
}

const routes = new Hono<ApiBindings>()
  .get('/:id', (c) => {
    const found = authorizedContext(c);
    if (found instanceof Response) return found;
    const deps = c.get('deps');
    const source = getChatRow(deps.sqlite, found.conversation.messageId);
    if (!source || source.jobId !== found.conversation.id) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'private, no-store');
    return c.json({
      conversationId: found.conversation.id,
      gameId: found.conversation.gameId,
      branchId: found.conversation.branchId,
      kind: found.conversation.kind,
      source: { id: source.id, at: source.at, text: source.text },
      messages: listSince(deps.sqlite, found.conversation.id, 0, 1000).map((row) => ({
        id: row.id,
        at: row.at,
        actor: row.actor,
        text: row.text,
      })),
      report: found.report && {
        id: found.report.id,
        buildHash: found.report.buildHash,
        releaseId: found.report.releaseId,
        text: found.report.text,
        error: found.report.errorJson ? JSON.parse(found.report.errorJson) : null,
        screenshot: found.report.screenshot,
        hasBundle: !!found.report.bundleKey,
      },
    });
  })
  .get('/:id/bundle', async (c) => {
    const found = authorizedContext(c);
    if (found instanceof Response) return found;
    if (!found.report?.bundleKey) return c.json({ error: 'not_found' }, 404);
    const bytes = await readBlob(c.get('deps').blobStore, found.report.bundleKey as BlobHash);
    if (!bytes) return c.json({ error: 'not_found' }, 404);
    return c.body(new Uint8Array(bytes), 200, {
      'content-type': 'application/octet-stream',
      'cache-control': 'private, no-store',
    });
  });

export default routes;
