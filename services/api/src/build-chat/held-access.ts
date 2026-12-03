import type { AppDeps } from '../app/types.js';
import { findReport } from '../reports/store.js';
import { maySendReportToConversation } from '../reports/conversation-access.js';
import { voiceActor } from '../voice/access.js';

// Re-resolve both game and report permissions at each asynchronous boundary.
export function canUseHeldConversation(deps: AppDeps, id: string, gameId: string, creatorId: string): boolean {
  const row = deps.sqlite
    .prepare(
      `SELECT report_id AS reportId FROM agent_conversations
    WHERE id = ? AND game_id = ? AND creator_id = ?`,
    )
    .get(id, gameId, creatorId) as { reportId: string | null } | undefined;
  if (!row || !voiceActor(deps.db, { kind: 'edit', game_id: gameId, creator_id: creatorId, session_id: id.slice(2) }))
    return false;
  if (!row.reportId) return true;
  try {
    const report = findReport(deps.db, row.reportId);
    return report.gameId === gameId && maySendReportToConversation(report, creatorId);
  } catch {
    return false;
  }
}
