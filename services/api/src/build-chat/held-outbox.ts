import type { AiurClient } from '@ogm/aiur-client';
import type { AppDeps } from '../app/types.js';
import { markMirror } from './store.js';
import { messageAttachments } from './attachments.js';
import { voiceActor } from '../voice/access.js';
import { heldWindowContextToken } from '../agent-conversations/routes.js';
import { canUseHeldConversation } from './held-access.js';

type Message = { id: string; conversationId: string; gameId: string; creatorId: string; aiurId: string; text: string };
type Pending = Message & { seq: number };

export async function sendHeldMessage(deps: AppDeps, client: AiurClient, row: Message): Promise<boolean> {
  const check = () => {
    if (!canUseHeldConversation(deps, row.conversationId, row.gameId, row.creatorId))
      throw new Error('conversation_access_revoked');
  };
  const attachments = messageAttachments(deps.sqlite, row.id);
  {
    const slot = Math.floor(Date.now() / 3_600_000);
    const token = heldWindowContextToken(deps, row.conversationId, row.gameId, slot);
    const base = new URL(
      `/internal/agent-conversations/${encodeURIComponent(row.conversationId)}`,
      deps.config.publicOrigin,
    ).href;
    const notice = [
      `Private conversation context is available at ${base} using the Authorization header Bearer ${token}.`,
      'When hasMore is true, fetch the next page by adding ?after=<nextAfter> to the context URL.',
      ...attachments.map(
        (attachment) => `${attachment.name}: ${base}/attachments/${encodeURIComponent(attachment.id)}`,
      ),
    ].join('\n');
    check();
    const result = await client.messageHeldConversation(
      row.aiurId,
      notice,
      `context-v2:${row.id}:${slot}`,
      AbortSignal.timeout(10_000),
    );
    if (result.warning === 'outcome_unknown') return false;
  }
  if (row.text) {
    check();
    const result = await client.messageHeldConversation(row.aiurId, row.text, row.id, AbortSignal.timeout(10_000));
    if (result.warning === 'outcome_unknown') return false;
  }
  return true;
}

// The source row is the durable outbox. Retry with the same message id after a
// timeout or restart, and do not overtake an earlier pending message.
const scanCursor = new WeakMap<AppDeps, number>();
export async function retryHeldMessages(deps: AppDeps): Promise<void> {
  const cursor = scanCursor.get(deps) ?? 0;
  const rows = deps.sqlite
    .prepare(
      `
    SELECT m.seq, m.id, m.job_id AS conversationId, c.game_id AS gameId, c.creator_id AS creatorId, c.aiur_conversation_id AS aiurId, m.text
    FROM build_chat_messages m JOIN agent_conversations c ON c.id = m.job_id
    WHERE m.mirror_state = 'pending' AND m.actor = 'creator' AND m.kind = 'text'
      AND m.text IS NOT NULL AND c.phase = 'released' AND c.aiur_conversation_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM build_chat_messages earlier WHERE earlier.job_id = m.job_id
        AND earlier.actor = 'creator' AND earlier.kind = 'text' AND earlier.mirror_state = 'pending'
        AND earlier.text IS NOT NULL AND earlier.seq < m.seq)
      AND m.seq > ?
    ORDER BY m.seq LIMIT 100
  `,
    )
    .all(cursor) as Pending[];
  if (!rows.length) {
    scanCursor.set(deps, 0);
    if (cursor) return retryHeldMessages(deps);
    return;
  }
  const blocked = new Set<string>();
  for (const row of rows) {
    scanCursor.set(deps, row.seq);
    if (blocked.has(row.conversationId)) continue;
    try {
      const actor = voiceActor(deps.db, {
        kind: 'edit',
        game_id: row.gameId,
        creator_id: row.creatorId,
        session_id: row.conversationId.slice(2),
      });
      if (!actor) {
        blocked.add(row.conversationId);
        continue;
      }
      const client = await deps.aiurClientForGame(row.gameId);
      if (!(await sendHeldMessage(deps, client, row))) {
        blocked.add(row.conversationId);
        continue;
      }
      markMirror(deps.sqlite, row.id, 'sent');
    } catch (error) {
      blocked.add(row.conversationId);
      deps.log({ event: 'held-message-retry-error', messageId: row.id, error: (error as Error).name });
    }
  }
}

const running = new WeakSet<AppDeps>();
export function startHeldOutbox(deps: AppDeps): void {
  if (running.has(deps) || deps.config.chatPollMs === undefined) return;
  running.add(deps);
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await retryHeldMessages(deps);
    } catch (error) {
      deps.log({ event: 'held-outbox-error', error: (error as Error).name });
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), deps.config.chatPollMs);
  timer.unref();
  void tick();
}
