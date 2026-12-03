import { Notification as NotificationSchema, type Notification } from '@ogm/contracts';
import type { AppDeps } from '../app/types.js';
import { insertNotification } from '../notify/store.js';
import { voiceActor } from '../voice/access.js';
import { findReport } from '../reports/store.js';
import { maySendReportToConversation } from '../reports/conversation-access.js';
import { syncHeldThread } from './held-thread.js';
import { createHeldReconciler } from './held-reconcile.js';

type Conversation = {
  rowid: number;
  id: string;
  gameId: string;
  creatorId: string;
  ticket: string;
  reportId: string | null;
};
type Pending = {
  rowid: number;
  id: string;
  userId: string;
  title: string;
  body: string;
  url: string | null;
  dataJson: string;
  createdAt: string;
  readAt: string | null;
};

function authorized(deps: AppDeps, conversation: Conversation): boolean {
  if (
    !voiceActor(deps.db, {
      kind: 'edit',
      game_id: conversation.gameId,
      creator_id: conversation.creatorId,
      session_id: conversation.id.slice(2),
    })
  )
    return false;
  if (!conversation.reportId) return true;
  try {
    const report = findReport(deps.db, conversation.reportId);
    return report.gameId === conversation.gameId && maySendReportToConversation(report, conversation.creatorId);
  } catch {
    return false;
  }
}

// Poll a bounded rotating page, so closed clients still receive replies and a
// failing or busy daemon cannot permanently starve later conversations.
export function createHeldNotifier(deps: AppDeps, deliver: (notification: Notification) => Promise<void>) {
  let cursor = 0;
  let pendingCursor = 0;
  let running = false;
  const reconcile = createHeldReconciler(deps);
  return async () => {
    if (running) return;
    running = true;
    try {
      await reconcile();
      let conversations = deps.sqlite
        .prepare(
          `SELECT rowid, id, game_id AS gameId, creator_id AS creatorId, aiur_ticket AS ticket, report_id AS reportId
        FROM agent_conversations WHERE phase = 'released' AND aiur_ticket IS NOT NULL AND rowid > ? ORDER BY rowid LIMIT 10`,
        )
        .all(cursor) as Conversation[];
      if (!conversations.length && cursor) {
        cursor = 0;
        conversations = deps.sqlite
          .prepare(
            `SELECT rowid, id, game_id AS gameId, creator_id AS creatorId, aiur_ticket AS ticket, report_id AS reportId
          FROM agent_conversations WHERE phase = 'released' AND aiur_ticket IS NOT NULL ORDER BY rowid LIMIT 10`,
          )
          .all() as Conversation[];
      }
      for (const conversation of conversations) {
        cursor = conversation.rowid;
        try {
          if (!authorized(deps, conversation)) continue;
          await syncHeldThread(
            deps.sqlite,
            await deps.aiurClientForGame(conversation.gameId),
            conversation.id,
            conversation.ticket,
            () => authorized(deps, conversation),
          );
          if (!authorized(deps, conversation)) continue;
          deps.sqlite
            .transaction(() => {
              const replies = deps.sqlite
                .prepare(
                  `SELECT m.id FROM build_chat_messages m WHERE m.job_id = ? AND m.aiur_topic = 'held-thread-reply'
              AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.kind = 'conversation.reply' AND json_valid(n.data_json)
                AND json_extract(n.data_json, '$.messageId') = m.id) ORDER BY m.seq`,
                )
                .all(conversation.id) as { id: string }[];
              for (const reply of replies)
                insertNotification(deps.sqlite, {
                  userId: conversation.creatorId,
                  kind: 'conversation.reply',
                  title: 'Your agent replied',
                  body: 'Open your game to continue the conversation.',
                  url: `/play/${conversation.gameId}`,
                  data: {
                    gameId: conversation.gameId,
                    conversationId: conversation.id,
                    messageId: reply.id,
                    deliveryPending: 1,
                  },
                });
            })
            .immediate();
        } catch (error) {
          deps.log({ event: 'held_reply_sync_error', conversationId: conversation.id, error: (error as Error).name });
        }
      }
      const pendingQuery = deps.sqlite
        .prepare(`SELECT rowid, id, user_id AS userId, title, body, url, data_json AS dataJson,
        created_at AS createdAt, read_at AS readAt FROM notifications WHERE kind = 'conversation.reply'
        AND json_valid(data_json) AND json_extract(data_json, '$.deliveryPending') = 1 AND rowid > ? ORDER BY rowid LIMIT 100`);
      let pending = pendingQuery.all(pendingCursor) as Pending[];
      if (!pending.length && pendingCursor) {
        pendingCursor = 0;
        pending = pendingQuery.all(0) as Pending[];
      }
      for (const row of pending) {
        pendingCursor = row.rowid;
        try {
          const data = JSON.parse(row.dataJson) as Record<string, string | number>;
          const conversation = deps.sqlite
            .prepare(
              `SELECT rowid, id, game_id AS gameId, creator_id AS creatorId, aiur_ticket AS ticket, report_id AS reportId
            FROM agent_conversations WHERE id = ? AND creator_id = ? AND phase = 'released'`,
            )
            .get(data.conversationId, row.userId) as Conversation | undefined;
          if (!conversation || !authorized(deps, conversation)) continue;
          await deliver(
            NotificationSchema.parse({
              ...row,
              kind: 'conversation.reply',
              ...(row.url === null ? { url: undefined } : {}),
              data,
            }),
          );
          deps.sqlite
            .prepare('UPDATE notifications SET data_json = ? WHERE id = ?')
            .run(JSON.stringify({ ...data, deliveryPending: 0 }), row.id);
        } catch (error) {
          deps.log({ event: 'held_reply_delivery_error', error: (error as Error).name });
        }
      }
    } finally {
      running = false;
    }
  };
}
