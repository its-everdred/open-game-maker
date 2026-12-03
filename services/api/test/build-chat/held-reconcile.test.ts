import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { AiurHttpError } from '@ogm/aiur-client';
import { beginHeldConversation } from '../../src/build-chat/held-start.js';
import { createHeldReconciler } from '../../src/build-chat/held-reconcile.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('../../src/voice/access.js', () => ({
  voiceActor: () =>
    access.allowed
      ? { userId: users.owner.userId, familyId: users.owner.familyId, capability: 'creator', platformRole: 'none' }
      : null,
}));

describe('offline held admission recovery', () => {
  it('replaces a confirmed expired hold without a client', async () => {
    const deps = makeChatDeps();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const client = {
      startHeldConversation: vi
        .fn()
        .mockResolvedValueOnce({ conversation_id: 'held-1', ticket: '42' })
        .mockResolvedValue({ conversation_id: 'held-2', ticket: '43' }),
      heldConversation: vi.fn(async () => ({ status: 'expired' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi
        .fn()
        .mockRejectedValueOnce(new AiurHttpError(410, 'conversation_expired', 'expired', 'daemon'))
        .mockResolvedValue({}),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const input = {
      gameId: chatJob().gameId,
      branchId: 'main',
      kind: 'edit' as const,
      idempotencyKey: 'expired',
      text: 'Original words',
    };
    await expect(beginHeldConversation(deps, users.owner, input)).rejects.toThrow('expired');
    deps.sqlite.prepare("UPDATE agent_conversations SET updated_at = '2000-01-01T00:00:00.000Z'").run();
    await createHeldReconciler(deps)();
    expect(client.startHeldConversation).toHaveBeenCalledTimes(2);
    expect(client.releaseHeldConversation).toHaveBeenLastCalledWith('held-2', expect.any(AbortSignal));
    expect(
      deps.sqlite.prepare('SELECT phase FROM agent_conversations WHERE idempotency_key = ?').get('expired'),
    ).toEqual({ phase: 'released' });
  }, 120_000);
  it('retries a safely rejected creation after access is restored', async () => {
    const deps = makeChatDeps();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const client = {
      startHeldConversation: vi
        .fn()
        .mockRejectedValueOnce(new AiurHttpError(401, 'unauthorized', 'unauthorized', 'daemon'))
        .mockResolvedValue({ conversation_id: 'held-1', ticket: '42' }),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const input = {
      gameId: chatJob().gameId,
      branchId: 'main',
      kind: 'edit' as const,
      idempotencyKey: 'rejected',
      text: 'Original words',
    };
    await expect(beginHeldConversation(deps, users.owner, input)).rejects.toThrow('unauthorized');
    const reconcile = createHeldReconciler(deps);
    await reconcile();
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
    deps.sqlite.prepare("UPDATE agent_conversations SET updated_at = '2000-01-01T00:00:00.000Z'").run();
    await reconcile();
    expect(client.startHeldConversation).toHaveBeenCalledTimes(2);
    expect(client.releaseHeldConversation).toHaveBeenCalledOnce();
  }, 120_000);
  it('retries an existing held worker without a client and respects revoked access', async () => {
    const deps = makeChatDeps();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const client = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi
        .fn()
        .mockRejectedValueOnce(new Error('temporary'))
        .mockImplementation(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const input = {
      gameId: chatJob().gameId,
      branchId: 'main',
      kind: 'edit' as const,
      idempotencyKey: 'offline',
      text: 'Original words',
    };
    await expect(beginHeldConversation(deps, users.owner, input)).rejects.toThrow('temporary');
    deps.sqlite.prepare("UPDATE agent_conversations SET updated_at = '2000-01-01T00:00:00.000Z'").run();
    const reconcile = createHeldReconciler(deps);
    access.allowed = false;
    try {
      await reconcile();
      expect(client.releaseHeldConversation).not.toHaveBeenCalled();
    } finally {
      access.allowed = true;
    }
    await reconcile();
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
    expect(client.releaseHeldConversation).toHaveBeenCalledOnce();
    expect(
      deps.sqlite.prepare('SELECT phase FROM agent_conversations WHERE idempotency_key = ?').get('offline'),
    ).toEqual({ phase: 'released' });
  }, 120_000);

  it('retries release but never recreates an unknown start', async () => {
    const deps = makeChatDeps();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const client = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn().mockRejectedValueOnce(new Error('release unavailable')).mockResolvedValue({}),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const input = {
      gameId: chatJob().gameId,
      branchId: 'main',
      kind: 'edit' as const,
      idempotencyKey: 'sent',
      text: 'Original words',
    };
    await expect(beginHeldConversation(deps, users.owner, input)).rejects.toThrow('release unavailable');
    client.startHeldConversation.mockRejectedValueOnce(new Error('outcome unknown'));
    await expect(beginHeldConversation(deps, users.owner, { ...input, idempotencyKey: 'unknown' })).rejects.toThrow(
      'outcome unknown',
    );
    deps.sqlite.prepare("UPDATE agent_conversations SET updated_at = '2000-01-01T00:00:00.000Z'").run();
    await createHeldReconciler(deps)();
    expect(client.startHeldConversation).toHaveBeenCalledTimes(2);
    expect(client.releaseHeldConversation).toHaveBeenCalledTimes(2);
    expect(deps.sqlite.prepare('SELECT phase FROM agent_conversations WHERE idempotency_key = ?').get('sent')).toEqual({
      phase: 'released',
    });
    expect(
      deps.sqlite.prepare('SELECT phase FROM agent_conversations WHERE idempotency_key = ?').get('unknown'),
    ).toEqual({ phase: 'creating' });
  }, 120_000);
});
