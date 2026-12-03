import type { AppDeps } from '../app/types.js';
import { voiceActor } from '../voice/access.js';
import { canUseHeldConversation } from './held-access.js';
import { beginHeldConversation } from './held-start.js';
import { getChatRow } from './store.js';

type Pending = {
  rowid: number;
  id: string;
  gameId: string;
  creatorId: string;
  branchId: string;
  kind: 'edit' | 'repair';
  idempotencyKey: string;
  reportId: string | null;
  messageId: string;
};

// A new row is safe to claim and held/sent identities can be resumed. A
// creating row has an unknown upstream outcome and must not be claimed again.
export function createHeldReconciler(deps: AppDeps) {
  let cursor = 0;
  return async () => {
    const query = deps.sqlite.prepare(`SELECT rowid, id, game_id AS gameId, creator_id AS creatorId,
      branch_id AS branchId, kind, idempotency_key AS idempotencyKey, report_id AS reportId, message_id AS messageId
      FROM agent_conversations WHERE phase IN ('new', 'held', 'sent') AND updated_at <= ? AND rowid > ? ORDER BY rowid LIMIT 10`);
    // Leave in-flight foreground requests time to complete before reconciling.
    const cutoff = new Date(Date.now() - 30_000).toISOString();
    let rows = query.all(cutoff, cursor) as Pending[];
    if (!rows.length && cursor) {
      cursor = 0;
      rows = query.all(cutoff, 0) as Pending[];
    }
    for (const row of rows) {
      cursor = row.rowid;
      try {
        if (!canUseHeldConversation(deps, row.id, row.gameId, row.creatorId)) continue;
        const actor = voiceActor(deps.db, {
          kind: 'edit',
          game_id: row.gameId,
          creator_id: row.creatorId,
          session_id: row.id.slice(2),
        });
        const message = getChatRow(deps.sqlite, row.messageId);
        if (!actor || !message || message.jobId !== row.id || message.actor !== 'creator' || !message.text) continue;
        await beginHeldConversation(
          deps,
          { kind: 'user', ...actor, displayName: actor.userId },
          {
            gameId: row.gameId,
            branchId: row.branchId,
            kind: row.kind,
            idempotencyKey: row.idempotencyKey,
            ...(row.reportId ? { reportId: row.reportId } : {}),
            text: message.text,
          },
        );
      } catch (error) {
        deps.log({ event: 'held_admission_reconcile_error', conversationId: row.id, error: (error as Error).name });
      }
    }
  };
}
