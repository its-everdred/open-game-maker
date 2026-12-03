import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';
import { getChatRow, insertChatRow } from '../../src/build-chat/store.js';
import { retryHeldMessages } from '../../src/build-chat/held-outbox.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true, blocked: '' }));
vi.mock('../../src/voice/access.js', () => ({
  voiceActor: (_db: unknown, target: { creator_id: string }) =>
    access.allowed && target.creator_id !== access.blocked ? { userId: 'creator' } : null,
}));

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
    expect(getChatRow(deps.sqlite, 'm_later')?.mirrorState).toBe('pending');
    await retryHeldMessages(deps);
    expect(getChatRow(deps.sqlite, 'm_later')?.mirrorState).toBe('sent');
    expect(send).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenNthCalledWith(2, 'held-1', 'Keep going', 'm_followup', expect.any(AbortSignal));
    expect(send).toHaveBeenLastCalledWith('held-1', 'Then this', 'm_later', expect.any(AbortSignal));
  });

  it('delivers another conversation behind a revoked creator backlog', async () => {
    const deps = makeChatDeps();
    const create = async (creatorId: string, key: string) => {
      const record = createHeldRecord(deps.sqlite, {
        gameId: chatJob().gameId,
        creatorId,
        branchId: 'main',
        kind: 'edit',
        idempotencyKey: key,
        text: 'hello',
      });
      const store = heldAdmissionStore(deps.sqlite, record.id);
      await store.claim();
      await store.recordHeld({ conversation_id: `held-${key}`, ticket: '42' });
      await store.recordSent();
      await store.recordReleased();
      return record;
    };
    const blocked = await create(users.owner.userId, 'blocked');
    const healthy = await create(users.sibling.userId, 'healthy');
    for (let i = 0; i < 100; i++)
      insertChatRow(deps.sqlite, {
        id: `m_blocked_${i}`,
        jobId: blocked.id,
        actor: 'creator',
        kind: 'text',
        text: 'waiting',
        mirrorState: 'pending',
      });
    insertChatRow(deps.sqlite, {
      id: 'm_healthy',
      jobId: healthy.id,
      actor: 'creator',
      kind: 'text',
      text: 'deliver',
      mirrorState: 'pending',
    });
    const send = vi.fn().mockResolvedValue({ request_id: '1' });
    deps.aiurClientForGame = async () => ({ messageHeldConversation: send }) as unknown as AiurClient;
    access.blocked = users.owner.userId;
    try {
      await retryHeldMessages(deps);
      expect(getChatRow(deps.sqlite, 'm_healthy')?.mirrorState).toBe('sent');
    } finally {
      access.blocked = '';
    }
  });
});
