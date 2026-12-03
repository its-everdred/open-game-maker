import type { AiurClient } from '@ogm/aiur-client';
import type { AppDeps } from '../app/types.js';
import { markMirror } from './store.js';
import { messageAttachments } from './attachments.js';
import { voiceActor } from '../voice/access.js';

type Pending = { id: string; conversationId: string; gameId: string; creatorId: string; aiurId: string; text: string };

export async function sendHeldMessage(deps: AppDeps, client: AiurClient, row: Pending): Promise<boolean> {
  const attachments = messageAttachments(deps.sqlite, row.id);
  if (attachments.length) {
    const base = new URL(
      `/internal/agent-conversations/${encodeURIComponent(row.conversationId)}`,
      deps.config.publicOrigin,
    ).href;
    const notice = [
      'Private attachments are available using the scoped bearer from the opening context:',
      ...attachments.map(
        (attachment) => `${attachment.name}: ${base}/attachments/${encodeURIComponent(attachment.id)}`,
      ),
    ].join('\n');
    const result = await client.messageHeldConversation(row.aiurId, notice, `attachments:${row.id}`);
    if (result.warning === 'outcome_unknown') return false;
  }
  if (row.text) {
    const result = await client.messageHeldConversation(row.aiurId, row.text, row.id);
    if (result.warning === 'outcome_unknown') return false;
  }
  return true;
}

// The source row is the durable outbox. Retry with the same message id after a
// timeout or restart, and do not overtake an earlier pending message.
export async function retryHeldMessages(deps: AppDeps): Promise<void> {
  const rows = deps.sqlite
    .prepare(
      `
    SELECT m.id, m.job_id AS conversationId, c.game_id AS gameId, c.creator_id AS creatorId, c.aiur_conversation_id AS aiurId, m.text
    FROM build_chat_messages m JOIN agent_conversations c ON c.id = m.job_id
    WHERE m.mirror_state = 'pending' AND m.actor = 'creator' AND m.kind = 'text'
      AND m.text IS NOT NULL AND c.phase = 'released' AND c.aiur_conversation_id IS NOT NULL
    ORDER BY m.seq LIMIT 100
  `,
    )
    .all() as Pending[];
  const blocked = new Set<string>();
  for (const row of rows) {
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
