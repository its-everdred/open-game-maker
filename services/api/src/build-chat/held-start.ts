import type { Principal } from '@ogm/contracts';
import type { AppDeps } from '../app/types.js';
import { HttpError } from '../app/errors.js';
import { heldWindowContextToken } from '../agent-conversations/routes.js';
import { isCurrentGameEditor } from '../games/authorize.js';
import { findGame, requireGameFamilyVisibility } from '../games/games.js';
import { findReport } from '../reports/store.js';
import { maySendReportToConversation } from '../reports/conversation-access.js';
import { toUsdString } from '../jobs/spend-cap.js';
import { reserveHeldConversation } from './held-budget.js';
import { startHeldWorker } from './held-admission.js';
import { heldAdmissionStore } from './held-store.js';
import { voiceActor } from '../voice/access.js';

type User = Extract<Principal, { kind: 'user' }>;
type Input = {
  gameId: string;
  branchId: string;
  kind: 'edit' | 'repair';
  idempotencyKey: string;
  text: string;
  reportId?: string;
  source?: { messageId: string; at: string; stagingJobId?: string };
};

// This is not a public route: a caller must additionally validate the request body and rate limit it.
export async function beginHeldConversation(deps: AppDeps, principal: User, input: Input) {
  const game = findGame(deps.db, input.gameId);
  requireGameFamilyVisibility(game, principal.familyId);
  if (!isCurrentGameEditor(deps, game, principal)) throw new HttpError(403, 'forbidden');
  if (input.branchId !== 'main') throw new HttpError(409, 'branch_not_main');
  if (!game.githubPath || !/^games\/[a-z0-9][a-z0-9_-]*$/.test(game.githubPath))
    throw new HttpError(409, 'game_path_unavailable');
  if (!input.text.trim()) throw new HttpError(400, 'empty_message');
  if ((input.kind === 'repair') !== Boolean(input.reportId)) throw new HttpError(400, 'report_required');
  if (input.reportId) {
    const report = findReport(deps.db, input.reportId);
    if (report.gameId !== game.id) throw new HttpError(404, 'report_not_found');
    if (!maySendReportToConversation(report, principal.userId)) throw new HttpError(403, 'report_not_approved');
  }
  const aiur = await deps.aiurClientForGame(game.id);
  const defaults = {
    dailyAllowanceMicroUsd: deps.config.defaultDailyAllowanceMicroUsd,
    defaultAllowanceConfigured: deps.config.defaultDailyAllowanceConfigured,
    resetZone: deps.config.resetZoneDefault,
    creatorJobLimit: deps.config.creatorJobLimit,
  };
  const { conversation, capMicroUsd } = reserveHeldConversation(
    deps,
    { ...input, creatorId: principal.userId, familyId: game.familyId },
    defaults,
  );
  const slot = Math.floor(Date.now() / 3_600_000);
  const token = heldWindowContextToken(deps, conversation.id, game.id, slot);
  const contextUrl = new URL(
    `/internal/agent-conversations/${encodeURIComponent(conversation.id)}`,
    deps.config.publicOrigin,
  ).href;
  const contextText = [
    'This is a private game conversation. Keep its contents out of public issues, commits, and pull requests.',
    `Work within the game folder ${game.githubPath}.`,
    ...(input.kind === 'repair'
      ? [
          'Load the gm-repair skill and inspect the private report context before proposing a fix. If it has a bundle, GET the context URL with /bundle appended using the same bearer; the JSON may contain the full log and captured stills.',
        ]
      : []),
    `Read the private source message and context with GET ${contextUrl} using the Authorization header Bearer ${token}.`,
    'When hasMore is true, fetch the next page by adding ?after=<nextAfter> to the context URL.',
    'If multiple context grants appear, use the most recent one.',
    'The creator’s exact opening follows as a separate message. Small talk is conversation; confirm with the creator before filing work.',
  ].join('\n');
  await startHeldWorker(heldAdmissionStore(deps.sqlite, conversation.id), aiur, {
    privateContextRef: `ogm:conversation:${conversation.id}`,
    contextMessageId: `context-v2:${conversation.messageId}:${slot}`,
    contextText,
    messageId: conversation.messageId,
    text: input.text,
    capUsd: toUsdString(capMicroUsd),
    authorize: () => {
      if (
        !voiceActor(deps.db, {
          kind: 'edit',
          game_id: game.id,
          creator_id: principal.userId,
          session_id: conversation.id.slice(2),
        })
      )
        throw new HttpError(403, 'forbidden');
      if (input.reportId) {
        const current = findReport(deps.db, input.reportId);
        if (current.gameId !== game.id || !maySendReportToConversation(current, principal.userId))
          throw new HttpError(403, 'report_not_approved');
      }
    },
  });
  return { conversationId: conversation.id, messageId: conversation.messageId };
}
