import { describe, expect, it } from 'vitest';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';
import { getChatRow, insertChatRow } from '../../src/build-chat/store.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const input = {
  gameId: chatJob().gameId,
  creatorId: users.owner.userId,
  branchId: 'main',
  kind: 'edit' as const,
  idempotencyKey: 'edit-1',
  text: 'exact words',
};

describe('held conversation store', () => {
  it('atomically retains the exact opening and reuses only the same request', () => {
    const { sqlite } = makeChatDeps();
    const first = createHeldRecord(sqlite, input);
    expect(createHeldRecord(sqlite, input)).toEqual(first);
    expect(getChatRow(sqlite, first.messageId)).toMatchObject({
      jobId: first.id,
      text: 'exact words',
      actor: 'creator',
    });
    expect(() => createHeldRecord(sqlite, { ...input, text: 'different' })).toThrow('idempotency_key_conflict');
    expect(() => createHeldRecord(sqlite, { ...input, branchId: 'other' })).toThrow('idempotency_key_conflict');
  });

  it('durably fences creation and never regresses a released phase', async () => {
    const { sqlite } = makeChatDeps();
    const first = createHeldRecord(sqlite, input);
    const a = heldAdmissionStore(sqlite, first.id);
    const b = heldAdmissionStore(sqlite, first.id);
    expect(await a.claim()).toBe(true);
    expect(await b.claim()).toBe(false);
    await a.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await expect(b.recordHeld({ conversation_id: 'held-2', ticket: '99' })).rejects.toThrow(
      'conversation_identity_conflict',
    );
    await a.recordSent();
    await a.recordReleased();
    await b.resetExpired({ conversation_id: 'held-1', ticket: '42' });
    await b.recordSent();
    expect(await b.read()).toEqual({ phase: 'released', held: { conversation_id: 'held-1', ticket: '42' } });
  });

  it('clears only the matching expired identity before a new claim', async () => {
    const { sqlite } = makeChatDeps();
    const first = createHeldRecord(sqlite, input);
    const store = heldAdmissionStore(sqlite, first.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await store.resetExpired({ conversation_id: 'other', ticket: '42' });
    expect((await store.read()).phase).toBe('held');
    await store.resetExpired({ conversation_id: 'held-1', ticket: '42' });
    expect(await store.read()).toEqual({ phase: 'new' });
    expect(await store.claim()).toBe(true);
  });

  it('preserves a voice source message id and timestamp, and rejects changed source provenance', () => {
    const { sqlite } = makeChatDeps();
    const source = { messageId: 'm_voice', at: '2026-12-03T01:02:03.000Z' };
    const first = createHeldRecord(sqlite, { ...input, source });
    expect(first.messageId).toBe(source.messageId);
    expect(getChatRow(sqlite, source.messageId)).toMatchObject({ at: source.at, text: input.text });
    expect(() => createHeldRecord(sqlite, { ...input, source: { ...source, at: '2026-12-03T01:02:04.000Z' } })).toThrow(
      'idempotency_key_conflict',
    );
  });

  it('moves a staged voice turn into the conversation without changing its identity or time', () => {
    const { sqlite } = makeChatDeps();
    const source = { messageId: 'm_voice', at: '2026-12-03T01:02:03.000Z', stagingJobId: 'voice:edit-session' };
    insertChatRow(sqlite, {
      id: source.messageId,
      jobId: source.stagingJobId,
      at: source.at,
      actor: 'creator',
      kind: 'text',
      text: input.text,
    });
    const conversation = createHeldRecord(sqlite, { ...input, source });
    expect(getChatRow(sqlite, source.messageId)).toMatchObject({
      jobId: conversation.id,
      at: source.at,
      text: input.text,
    });
  });
});
