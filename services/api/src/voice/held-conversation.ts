import type { VoiceTarget } from '@ogm/contracts';
import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import type { AppDeps } from '../app/types.js';
import { beginHeldConversation } from '../build-chat/held-start.js';
import { getChatRow, insertChatRow } from '../build-chat/store.js';
import { allowJobCreate } from '../jobs/rate-limit.js';
import { editAdmissionKey } from './briefing-push.js';
import { voiceActor } from './access.js';

type EditTarget = Extract<VoiceTarget, { kind: 'edit' }>;

export function voiceConversation(
  deps: AppDeps,
  target: EditTarget,
): { id: string; phase: string; aiurId: string | null; idempotencyKey: string } | null {
  const columns = 'id, phase, aiur_conversation_id AS aiurId, idempotency_key AS idempotencyKey';
  const row = target.job_id?.startsWith('c_')
    ? deps.sqlite
        .prepare(`SELECT ${columns} FROM agent_conversations WHERE id = ? AND game_id = ? AND creator_id = ?`)
        .get(target.job_id, target.game_id, target.creator_id)
    : deps.sqlite
        .prepare(
          `SELECT ${columns} FROM agent_conversations WHERE idempotency_key = ? AND game_id = ? AND creator_id = ?`,
        )
        .get(editAdmissionKey(target), target.game_id, target.creator_id);
  return (row as { id: string; phase: string; aiurId: string | null; idempotencyKey: string } | undefined) ?? null;
}

// Stage the final turn before admission, so a retry retains the original id and time.
export async function startVoiceConversation(deps: AppDeps, target: EditTarget, text: string, messageId: string) {
  const actor = voiceActor(deps.db, target);
  if (!actor) throw new Error('voice_access_revoked');
  if (target.job_id?.startsWith('c_') && !voiceConversation(deps, target))
    throw new Error('voice_conversation_not_found');
  if (!voiceConversation(deps, target) && !allowJobCreate(deps, actor.userId)) throw new Error('voice_rate_limited');
  const stagingJobId = `voice:${target.game_id}:${target.creator_id}:${target.session_id}`;
  const { row, inserted } = insertChatRow(deps.sqlite, {
    id: messageId,
    jobId: stagingJobId,
    actor: 'creator',
    kind: 'text',
    text,
  });
  if (
    !row ||
    (row.jobId !== stagingJobId && row.jobId !== voiceConversation(deps, target)?.id) ||
    row.text !== text ||
    row.actor !== 'creator'
  )
    throw new Error('voice_message_conflict');
  const result = await beginHeldConversation(
    deps,
    {
      kind: 'user',
      ...actor,
      displayName:
        deps.db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, actor.userId)).get()
          ?.name ?? actor.userId,
    },
    {
      gameId: target.game_id,
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: editAdmissionKey(target),
      text,
      source: { messageId, at: row.at, stagingJobId },
    },
  );
  return { ...result, inserted };
}
