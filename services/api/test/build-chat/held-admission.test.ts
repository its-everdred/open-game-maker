import { describe, expect, it, vi } from 'vitest';
import { AiurHttpError } from '@ogm/aiur-client';
import { startHeldWorker, type HeldAdmissionStore } from '../../src/build-chat/held-admission.js';

function setup() {
  const calls: string[] = [];
  let state: Awaited<ReturnType<HeldAdmissionStore['read']>> = { phase: 'new' };
  const store: HeldAdmissionStore = {
    read: async () => state,
    claim: async () => {
      if (state.phase !== 'new') return false;
      state = { phase: 'creating' };
      return true;
    },
    resetRejectedClaim: async () => {
      state = { phase: 'new' };
    },
    resetExpired: async (held) => {
      if ((state.phase === 'held' || state.phase === 'sent') && state.held.conversation_id === held.conversation_id)
        state = { phase: 'new' };
    },
    recordHeld: async (held) => {
      calls.push('persist-held');
      state = { phase: 'held', held };
    },
    recordSent: async () => {
      calls.push('persist-sent');
      if (state.phase !== 'held') throw Error('unexpected state');
      state = { ...state, phase: 'sent' };
    },
    recordReleased: async () => {
      calls.push('persist-released');
      if (state.phase !== 'sent') throw Error('unexpected state');
      state = { ...state, phase: 'released' };
    },
  };
  const held = { conversation_id: 'held-1', ticket: '42' };
  const client = {
    startHeldConversation: vi.fn(async () => {
      calls.push('start');
      return held;
    }),
    heldConversation: vi.fn(async () => ({ status: 'expired' })),
    setSpendCap: vi.fn(async () => {
      calls.push('cap');
      return { cap_amount: '1.00', state: 'active' as const };
    }),
    messageHeldConversation: vi.fn(async () => {
      calls.push('message');
      return { request_id: '1' };
    }),
    releaseHeldConversation: vi.fn(async () => {
      calls.push('release');
    }),
  };
  const input = {
    privateContextRef: 'ogm:abc',
    messageId: 'm1',
    text: 'hello',
    capUsd: '1.00',
    contextMessageId: 'context-m1',
    contextText: 'private scoped context',
    authorize: () => {},
  };
  return { calls, store, client, input, state: () => state };
}

describe('held worker admission', () => {
  it('replaces a hold only after Aiur confirms it expired', async () => {
    const { client, store, input, state } = setup();
    client.releaseHeldConversation.mockRejectedValueOnce(
      new AiurHttpError(410, 'conversation_expired', 'expired', 'daemon'),
    );
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('expired');
    expect(client.heldConversation).toHaveBeenCalledWith('held-1', expect.any(AbortSignal));
    expect(state().phase).toBe('new');
    await startHeldWorker(store, client, input);
    expect(state().phase).toBe('released');
    expect(client.startHeldConversation).toHaveBeenCalledTimes(2);
  });

  it('keeps the hold fenced when Aiur cannot confirm expiry', async () => {
    const { client, store, input, state } = setup();
    client.releaseHeldConversation.mockRejectedValueOnce(
      new AiurHttpError(410, 'conversation_expired', 'expired', 'daemon'),
    );
    client.heldConversation.mockResolvedValueOnce({ status: 'released' });
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('expired');
    expect(client.heldConversation).toHaveBeenCalledWith('held-1', expect.any(AbortSignal));
    expect(state().phase).toBe('sent');
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
  });
  it.each([401, 403, 404, 405])('retries a start rejected before dispatch with HTTP %s', async (status) => {
    const { client, store, input, state } = setup();
    client.startHeldConversation.mockRejectedValueOnce(
      new AiurHttpError(status, status === 404 ? 'http_404' : 'rejected', 'rejected', 'daemon'),
    );
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('rejected');
    expect(state().phase).toBe('new');
    await startHeldWorker(store, client, input);
    expect(state().phase).toBe('released');
    expect(client.startHeldConversation).toHaveBeenCalledTimes(2);
  });

  it('keeps the creation fence for an application-level 404 with an unknown outcome', async () => {
    const { client, store, input, state } = setup();
    client.startHeldConversation.mockRejectedValueOnce(
      new AiurHttpError(404, 'conversation_not_found', 'not found', 'daemon'),
    );
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('not found');
    expect(state().phase).toBe('creating');
  });
  it('persists its identity and delivers the first message after the cap and before release', async () => {
    const { calls, client, store, input, state } = setup();
    await startHeldWorker(store, client, input);
    expect(calls).toEqual([
      'start',
      'persist-held',
      'cap',
      'message',
      'message',
      'persist-sent',
      'release',
      'persist-released',
    ]);
    expect(client.startHeldConversation).toHaveBeenCalledWith('ogm:abc', expect.any(AbortSignal));
    expect(client.setSpendCap).toHaveBeenCalledWith('42', '1.00', expect.any(AbortSignal));
    expect(client.releaseHeldConversation).toHaveBeenCalledWith('held-1', expect.any(AbortSignal));
    expect(client.messageHeldConversation).toHaveBeenNthCalledWith(
      1,
      'held-1',
      'private scoped context',
      'context-m1',
      expect.any(AbortSignal),
    );
    expect(client.messageHeldConversation).toHaveBeenCalledWith('held-1', 'hello', 'm1', expect.any(AbortSignal));
    expect(state().phase).toBe('released');
  });

  it('never releases if a private message has an unknown delivery outcome', async () => {
    const { client, store, input, state } = setup();
    client.messageHeldConversation.mockResolvedValueOnce({ request_id: '', warning: 'outcome_unknown' } as never);
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('message_delivery_unknown');
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
    expect(state().phase).toBe('held');
  });

  it('does not send or release a conversation when the cap cannot be set', async () => {
    const { client, store, input, state } = setup();
    client.setSpendCap.mockRejectedValueOnce(new Error('cap unavailable'));
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('cap unavailable');
    expect(client.messageHeldConversation).not.toHaveBeenCalled();
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
    expect(state().phase).toBe('held');
  });

  it('does not forward private context or release after access is revoked during admission', async () => {
    const { client, store, input } = setup();
    let allowed = true;
    client.setSpendCap.mockImplementationOnce(async () => {
      allowed = false;
      return { cap_amount: '1.00', state: 'active' as const };
    });
    await expect(
      startHeldWorker(store, client, {
        ...input,
        authorize: () => {
          if (!allowed) throw new Error('forbidden');
        },
      }),
    ).rejects.toThrow('forbidden');
    expect(client.messageHeldConversation).not.toHaveBeenCalled();
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
  });

  it('does not release when access is revoked after the source message', async () => {
    const { client, store, input } = setup();
    let allowed = true;
    client.messageHeldConversation.mockResolvedValueOnce({ request_id: 'context' }).mockImplementationOnce(async () => {
      allowed = false;
      return { request_id: 'source' };
    });
    await expect(
      startHeldWorker(store, client, {
        ...input,
        authorize: () => {
          if (!allowed) throw new Error('forbidden');
        },
      }),
    ).rejects.toThrow('forbidden');
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
  });

  it('does not release when Aiur reports a different or exhausted cap', async () => {
    const { client, store, input } = setup();
    client.setSpendCap.mockResolvedValueOnce({ cap_amount: '0.25', state: 'active' });
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('spend_cap_unconfirmed');
    client.setSpendCap.mockResolvedValueOnce({ cap_amount: '1.00', state: 'budget_exhausted' } as never);
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('spend_cap_unconfirmed');
    client.setSpendCap.mockResolvedValueOnce({ cap_amount: '1.00', state: 'unavailable' } as never);
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('spend_cap_unconfirmed');
    expect(client.messageHeldConversation).not.toHaveBeenCalled();
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
  });

  it('does not repeat a start whose result was lost', async () => {
    const { client, store, input } = setup();
    client.startHeldConversation.mockRejectedValueOnce(new Error('connection lost'));
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('connection lost');
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('start_outcome_unknown');
    expect(client.startHeldConversation).toHaveBeenCalledTimes(1);
    expect(client.releaseHeldConversation).not.toHaveBeenCalled();
  });

  it('fences concurrent creation attempts before the upstream call', async () => {
    const { client, store, input } = setup();
    let finish!: (value: { conversation_id: string; ticket: string }) => void;
    client.startHeldConversation.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = startHeldWorker(store, client, input);
    await vi.waitFor(() => expect(client.startHeldConversation).toHaveBeenCalledOnce());
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('start_outcome_unknown');
    finish({ conversation_id: 'held-1', ticket: '42' });
    await first;
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
  });

  it('refreshes the private context before retrying a sent conversation without re-sending its first message', async () => {
    const { client, store, input } = setup();
    client.releaseHeldConversation.mockRejectedValueOnce(new Error('temporarily unavailable'));
    await expect(startHeldWorker(store, client, input)).rejects.toThrow('temporarily unavailable');
    await startHeldWorker(store, client, input);
    expect(client.startHeldConversation).toHaveBeenCalledTimes(1);
    expect(client.messageHeldConversation).toHaveBeenCalledTimes(3);
    expect(client.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      'private scoped context',
      'context-m1',
      expect.any(AbortSignal),
    );
    expect(client.releaseHeldConversation).toHaveBeenCalledTimes(2);
  });
});
