import { randomUUID } from 'node:crypto';
import type { Sqlite } from '@ogm/db';
import { HttpError } from '../app/errors.js';
import type { HeldAdmissionState, HeldAdmissionStore, HeldIdentity } from './held-admission.js';
import { getChatRow, insertChatRow, newMessageId } from './store.js';

type HeldRecord = {
  id: string;
  gameId: string;
  creatorId: string;
  branchId: string;
  kind: 'edit' | 'repair';
  idempotencyKey: string;
  reportId: string | null;
  messageId: string;
  phase: HeldAdmissionState['phase'];
  aiurConversationId: string | null;
  aiurTicket: string | null;
};
export type NewRecord = {
  gameId: string;
  creatorId: string;
  branchId: string;
  kind: 'edit' | 'repair';
  idempotencyKey: string;
  reportId?: string;
  text: string;
  source?: { messageId: string; at: string; stagingJobId?: string };
};
const columns = `id, game_id AS gameId, creator_id AS creatorId, branch_id AS branchId, kind,
  idempotency_key AS idempotencyKey, report_id AS reportId, message_id AS messageId,
  phase, aiur_conversation_id AS aiurConversationId, aiur_ticket AS aiurTicket`;

export function createHeldRecord(sqlite: Sqlite, input: NewRecord): HeldRecord {
  return sqlite
    .transaction(() => {
      const existing = sqlite
        .prepare(`SELECT ${columns} FROM agent_conversations WHERE creator_id = ? AND idempotency_key = ?`)
        .get(input.creatorId, input.idempotencyKey) as HeldRecord | undefined;
      if (existing) {
        const message = getChatRow(sqlite, existing.messageId);
        if (
          existing.gameId !== input.gameId ||
          existing.branchId !== input.branchId ||
          existing.kind !== input.kind ||
          existing.reportId !== (input.reportId ?? null) ||
          message?.text !== input.text ||
          (input.source !== undefined && (message?.id !== input.source.messageId || message?.at !== input.source.at))
        )
          throw new HttpError(409, 'idempotency_key_conflict');
        return existing;
      }
      const id = `c_${randomUUID()}`;
      const messageId = input.source?.messageId ?? newMessageId();
      const at = new Date().toISOString();
      sqlite
        .prepare(
          `INSERT INTO agent_conversations (id, game_id, creator_id, branch_id, kind, idempotency_key, report_id, message_id, phase, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
        )
        .run(
          id,
          input.gameId,
          input.creatorId,
          input.branchId,
          input.kind,
          input.idempotencyKey,
          input.reportId ?? null,
          messageId,
          at,
          at,
        );
      const staged = input.source?.stagingJobId ? getChatRow(sqlite, messageId) : null;
      if (staged) {
        if (
          staged.jobId !== input.source?.stagingJobId ||
          staged.at !== input.source?.at ||
          staged.actor !== 'creator' ||
          staged.kind !== 'text' ||
          staged.text !== input.text
        )
          throw new Error('conversation_message_conflict');
        sqlite.prepare('UPDATE build_chat_messages SET job_id = ? WHERE id = ?').run(id, messageId);
      } else {
        const message = insertChatRow(sqlite, {
          id: messageId,
          jobId: id,
          at: input.source?.at ?? at,
          actor: 'creator',
          kind: 'text',
          text: input.text,
        });
        if (!message.inserted) throw new Error('conversation_message_conflict');
      }
      return sqlite.prepare(`SELECT ${columns} FROM agent_conversations WHERE id = ?`).get(id) as HeldRecord;
    })
    .immediate();
}

export function heldAdmissionStore(sqlite: Sqlite, id: string): HeldAdmissionStore {
  function row(): HeldRecord {
    const found = sqlite.prepare(`SELECT ${columns} FROM agent_conversations WHERE id = ?`).get(id) as
      HeldRecord | undefined;
    if (!found) throw new HttpError(404, 'conversation_not_found');
    return found;
  }
  function state(): HeldAdmissionState {
    const found = row();
    if (found.phase === 'new' || found.phase === 'creating') return { phase: found.phase };
    if (!found.aiurConversationId || !found.aiurTicket) throw new Error('conversation_identity_missing');
    return { phase: found.phase, held: { conversation_id: found.aiurConversationId, ticket: found.aiurTicket } };
  }
  function advance(from: string, to: string): void {
    const changes = sqlite
      .prepare('UPDATE agent_conversations SET phase = ?, updated_at = ? WHERE id = ? AND phase = ?')
      .run(to, new Date().toISOString(), id, from).changes;
    if (!changes) {
      const current = row().phase;
      if (current !== to && !(to === 'sent' && current === 'released')) throw new Error('conversation_phase_conflict');
    }
  }
  function advanceHeld(from: string, to: string, held: HeldIdentity): void {
    const changes = sqlite
      .prepare(
        'UPDATE agent_conversations SET phase = ?, updated_at = ? WHERE id = ? AND phase = ? AND aiur_conversation_id = ? AND aiur_ticket = ?',
      )
      .run(to, new Date().toISOString(), id, from, held.conversation_id, held.ticket).changes;
    if (!changes) {
      const current = row();
      if (
        current.aiurConversationId !== held.conversation_id ||
        current.aiurTicket !== held.ticket ||
        (current.phase !== to && !(to === 'sent' && current.phase === 'released'))
      )
        throw new Error('conversation_phase_conflict');
    }
  }
  return {
    read: async () => state(),
    claim: async () =>
      sqlite
        .prepare("UPDATE agent_conversations SET phase = 'creating', updated_at = ? WHERE id = ? AND phase = 'new'")
        .run(new Date().toISOString(), id).changes === 1,
    resetRejectedClaim: async () => advance('creating', 'new'),
    resetExpired: async (held) => {
      sqlite
        .prepare(
          "UPDATE agent_conversations SET phase = 'new', aiur_conversation_id = NULL, aiur_ticket = NULL, updated_at = ? WHERE id = ? AND phase IN ('held', 'sent') AND aiur_conversation_id = ? AND aiur_ticket = ?",
        )
        .run(new Date().toISOString(), id, held.conversation_id, held.ticket);
    },
    recordHeld: async (held: HeldIdentity) => {
      const changes = sqlite
        .prepare(
          "UPDATE agent_conversations SET phase = 'held', aiur_conversation_id = ?, aiur_ticket = ?, updated_at = ? WHERE id = ? AND phase = 'creating'",
        )
        .run(held.conversation_id, held.ticket, new Date().toISOString(), id).changes;
      if (!changes) {
        const current = row();
        if (current.aiurConversationId !== held.conversation_id || current.aiurTicket !== held.ticket)
          throw new Error('conversation_identity_conflict');
      }
    },
    recordSent: async (held) => advanceHeld('held', 'sent', held),
    recordReleased: async (held) => advanceHeld('sent', 'released', held),
  };
}
