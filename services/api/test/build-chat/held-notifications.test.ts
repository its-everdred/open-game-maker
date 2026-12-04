import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';
import { createHeldNotifier } from '../../src/build-chat/held-notifications.js';
import { listNotifications } from '../../src/notify/store.js';
import { as, chatJob, makeChatApp } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => (access.allowed ? { userId: 'creator' } : null) }));

describe('offline conversation replies', () => {
  it('syncs without a client, persists one private notification, and retries delivery', async () => {
    const { app, deps } = await makeChatApp();
    const creatorId = 'u_8f1c2a4e-5b6d-4c7e-9f00-1a2b3c4d5e03';
    const record = createHeldRecord(deps.sqlite, {
      gameId: chatJob().gameId,
      creatorId,
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: 'offline',
      text: 'Hello',
    });
    const store = heldAdmissionStore(deps.sqlite, record.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    await store.recordSent({ conversation_id: 'held-1', ticket: '42' });
    await store.recordReleased({ conversation_id: 'held-1', ticket: '42' });
    const workerThread = vi.fn(async (_ticket: string, after: number) => ({
      issue_identifier: '42',
      conversation_id: 'worker',
      head_pos: 1,
      next_after: 1,
      observed_at: '2026-12-03T12:00:00Z',
      entries: after
        ? []
        : [{ pos: 1, kind: 'message', role: 'assistant', text: 'Private reply', at: '2026-12-03T12:00:00Z' }],
    }));
    deps.aiurClientForGame = async () => ({ workerThread }) as unknown as AiurClient;
    const deliver = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const notify = createHeldNotifier(deps, deliver);
    await notify();
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(listNotifications(deps.sqlite, creatorId, {})).toEqual([
      expect.objectContaining({ kind: 'conversation.reply', body: expect.not.stringContaining('Private reply') }),
    ]);
    access.allowed = false;
    await notify();
    expect(deliver).toHaveBeenCalledTimes(1);
    access.allowed = true;
    await notify();
    await notify();
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(listNotifications(deps.sqlite, creatorId, {})).toHaveLength(1);
    expect(
      deps.sqlite.prepare("SELECT text FROM build_chat_messages WHERE job_id = ? AND actor = 'agent'").get(record.id),
    ).toEqual({ text: 'Private reply' });
    const reopened = await app.request(
      `/api/v1/games/${chatJob().gameId}/conversations/${record.id}/messages?since=0`,
      { headers: as('owner') },
    );
    expect(reopened.status).toBe(200);
    expect(await reopened.json()).toMatchObject({
      messages: expect.arrayContaining([expect.objectContaining({ actor: 'agent', text: 'Private reply' })]),
    });
  }, 120_000);
});
