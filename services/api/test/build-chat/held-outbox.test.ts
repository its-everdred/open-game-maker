import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';
import { getChatRow, insertChatRow } from '../../src/build-chat/store.js';
import { retryHeldMessages } from '../../src/build-chat/held-outbox.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => (access.allowed ? { userId: 'creator' } : null) }));

describe('held conversation outbox', () => {
  it('retains an unknown delivery and retries the same id after a restart', async () => {
    const deps = makeChatDeps();
    const record = createHeldRecord(deps.sqlite, {
      gameId: chatJob().gameId,
      creatorId: users.owner.userId,
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: 'open',
      text: 'hello',
    });
    const store = heldAdmissionStore(deps.sqlite, record.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await store.recordSent();
    await store.recordReleased();
    insertChatRow(deps.sqlite, {
      id: 'm_followup',
      jobId: record.id,
      actor: 'creator',
      kind: 'text',
      text: 'Keep going',
      mirrorState: 'pending',
    });
    insertChatRow(deps.sqlite, {
      id: 'm_later',
      jobId: record.id,
      actor: 'creator',
      kind: 'text',
      text: 'Then this',
      mirrorState: 'pending',
    });
    const send = vi
      .fn()
      .mockResolvedValueOnce({ request_id: '', warning: 'outcome_unknown' })
      .mockResolvedValue({ request_id: '1' });
    deps.aiurClientForGame = async () => ({ messageHeldConversation: send }) as unknown as AiurClient;
    access.allowed = false;
    await retryHeldMessages(deps);
    expect(send).not.toHaveBeenCalled();
    access.allowed = true;
    await retryHeldMessages(deps);
    expect(getChatRow(deps.sqlite, 'm_followup')?.mirrorState).toBe('pending');
    expect(send).toHaveBeenCalledTimes(1);
    expect(getChatRow(deps.sqlite, 'm_later')?.mirrorState).toBe('pending');
    await retryHeldMessages(deps);
    expect(getChatRow(deps.sqlite, 'm_followup')?.mirrorState).toBe('sent');
    expect(getChatRow(deps.sqlite, 'm_later')?.mirrorState).toBe('sent');
    expect(send).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenNthCalledWith(2, 'held-1', 'Keep going', 'm_followup');
    expect(send).toHaveBeenLastCalledWith('held-1', 'Then this', 'm_later');
  });
});
