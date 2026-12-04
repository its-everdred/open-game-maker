import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';
import { getChatRow, insertChatRow } from '../../src/build-chat/store.js';
import { retryHeldMessages, sendHeldMessage } from '../../src/build-chat/held-outbox.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true, blocked: '' }));
vi.mock('../../src/voice/access.js', () => ({
  voiceActor: (_db: unknown, target: { creator_id: string }) =>
    access.allowed && target.creator_id !== access.blocked ? { userId: 'creator' } : null,
}));

describe('held conversation outbox', () => {
  it('does not send when access is revoked while acquiring the agent client', async () => {
    const deps = makeChatDeps();
    const record = createHeldRecord(deps.sqlite, {
      gameId: chatJob().gameId,
      creatorId: users.owner.userId,
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: 'revoked',
      text: 'hello',
    });
    const store = heldAdmissionStore(deps.sqlite, record.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await store.recordSent({ conversation_id: 'held-1', ticket: '42' });
    await store.recordReleased({ conversation_id: 'held-1', ticket: '42' });
    insertChatRow(deps.sqlite, {
      id: 'm_revoked',
      jobId: record.id,
      actor: 'creator',
      kind: 'text',
      text: 'private',
      mirrorState: 'pending',
    });
    const send = vi.fn().mockResolvedValue({ request_id: '1' });
    deps.aiurClientForGame = async () => {
      access.allowed = false;
      return { messageHeldConversation: send } as unknown as AiurClient;
    };
    try {
      await retryHeldMessages(deps);
      expect(send).not.toHaveBeenCalled();
      expect(getChatRow(deps.sqlite, 'm_revoked')?.mirrorState).toBe('pending');
    } finally {
      access.allowed = true;
    }
  });
  it('refreshes private context before a text-only follow-up', async () => {
    const deps = makeChatDeps();
    const send = vi.fn().mockResolvedValue({ request_id: '1' });
    const record = createHeldRecord(deps.sqlite, {
      gameId: chatJob().gameId,
      creatorId: users.owner.userId,
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: 'refresh',
      text: 'hello',
    });
    const store = heldAdmissionStore(deps.sqlite, record.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await store.recordSent({ conversation_id: 'held-1', ticket: '42' });
    await store.recordReleased({ conversation_id: 'held-1', ticket: '42' });
    await sendHeldMessage(deps, { messageHeldConversation: send } as unknown as AiurClient, {
      id: 'm_refresh',
      conversationId: record.id,
      gameId: record.gameId,
      creatorId: users.owner.userId,
      aiurId: 'held-1',
      text: 'Next',
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]![1]).toContain(`/internal/agent-conversations/${record.id}`);
    expect(send.mock.calls[1]![1]).toBe('Next');
  });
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
    await store.recordSent({ conversation_id: 'held-1', ticket: '42' });
    await store.recordReleased({ conversation_id: 'held-1', ticket: '42' });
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
    expect(send).toHaveBeenCalledTimes(5);
    expect(send).toHaveBeenNthCalledWith(3, 'held-1', 'Keep going', 'm_followup', expect.any(AbortSignal));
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
      await store.recordSent({ conversation_id: `held-${key}`, ticket: '42' });
      await store.recordReleased({ conversation_id: `held-${key}`, ticket: '42' });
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
