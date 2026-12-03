import type { AiurClient } from '@ogm/aiur-client';
import type { Sqlite } from '@ogm/db';
import { insertChatRow } from './store.js';

const CURSOR_TOPIC = 'held-thread-cursor';

// Persist each imported page and its cursor together. Operator messages contain
// the private bootstrap grant and must never be copied into creator-visible chat.
export async function syncHeldThread(
  sqlite: Sqlite,
  client: AiurClient,
  conversationId: string,
  ticket: string,
  authorize: () => boolean = () => true,
) {
  const marker = sqlite
    .prepare('SELECT text FROM build_chat_messages WHERE job_id = ? AND aiur_topic = ? ORDER BY seq DESC LIMIT 1')
    .get(conversationId, CURSOR_TOPIC) as { text: string | null } | undefined;
  let cursor = Number(marker?.text ?? 0);
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error('invalid_thread_cursor');
  for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
    if (!authorize()) throw new Error('conversation_access_revoked');
    const page = await client.workerThread(ticket, cursor, AbortSignal.timeout(10_000));
    if (!authorize()) throw new Error('conversation_access_revoked');
    if (page.issue_identifier !== ticket || page.next_after < cursor) throw new Error('invalid_thread_page');
    if (page.next_after === cursor) break;
    sqlite
      .transaction(() => {
        for (const entry of page.entries) {
          if (entry.kind !== 'message' || entry.role !== 'assistant' || !entry.text) continue;
          const parsed = entry.at ? Date.parse(entry.at) : NaN;
          insertChatRow(sqlite, {
            jobId: conversationId,
            ...(Number.isFinite(parsed) ? { at: new Date(parsed).toISOString() } : {}),
            actor: 'agent',
            kind: 'text',
            text: entry.text,
            aiur: { ticket, eventId: entry.pos, topic: 'held-thread-reply' },
          });
        }
        insertChatRow(sqlite, {
          jobId: conversationId,
          actor: 'system',
          kind: 'progress',
          text: String(page.next_after),
          aiur: { ticket, topic: CURSOR_TOPIC },
        });
      })
      .immediate();
    cursor = page.next_after;
    if (cursor >= page.head_pos) break;
  }
}
