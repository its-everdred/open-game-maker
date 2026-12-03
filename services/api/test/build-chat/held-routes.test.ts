import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { heldContextToken } from '../../src/agent-conversations/routes.js';
import { createHeldRecord, heldAdmissionStore } from '../../src/build-chat/held-store.js';

vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => ({ userId: 'creator' }) }));
import { as, chatJob, makeChatApp } from './setup.js';

describe('game conversation admission', () => {
  it('refuses an editor request to start an unapproved Player report', async () => {
    const { app, deps } = await makeChatApp();
    const gameId = chatJob().gameId;
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', gameId);
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, approval, reporter_type, created_at)
        VALUES ('pending-player', ?, 'build', 'sig', 'stored', 'wrong_behaviour', ?, 'pending', 'player', '2026-12-03T00:00:00.000Z')`,
      )
      .run(gameId, 'player');
    const startHeldConversation = vi.fn();
    deps.aiurClientForGame = async () => ({ startHeldConversation }) as unknown as AiurClient;
    const response = await app.request(`/api/v1/games/${gameId}/conversations`, {
      method: 'POST',
      headers: { ...as('owner'), 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: 'main',
        kind: 'repair',
        idempotencyKey: 'pending',
        text: 'Fix this',
        reportId: 'pending-player',
      }),
    });
    expect(response.status).toBe(403);
    expect(startHeldConversation).not.toHaveBeenCalled();
  }, 120_000);
  it('resumes a held opening using the stored original words and idempotency key', async () => {
    const { app, deps } = await makeChatApp();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const record = createHeldRecord(deps.sqlite, {
      gameId: chatJob().gameId,
      creatorId: 'u_8f1c2a4e-5b6d-4c7e-9f00-1a2b3c4d5e03',
      branchId: 'main',
      kind: 'edit',
      idempotencyKey: 'resume-test',
      text: 'original opening',
    });
    const store = heldAdmissionStore(deps.sqlite, record.id);
    await store.claim();
    await store.recordHeld({ conversation_id: 'held-1', ticket: '42' });
    const aiur = {
      startHeldConversation: vi.fn(),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    // Admission reserves before upstream creation; mirror that already-persisted reservation.
    deps.sqlite
      .prepare(
        'INSERT INTO draft_budget (draft_id, family_id, user_id, cap_micro_usd, started_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(
        record.id,
        'f_8f1c2a4e-5b6d-4c7e-9f00-1a2b3c4d5e02',
        'u_8f1c2a4e-5b6d-4c7e-9f00-1a2b3c4d5e03',
        1000000,
        '2026-12-03T00:00:00.000Z',
      );
    deps.aiurClientForGame = async () => aiur as unknown as AiurClient;
    const response = await app.request(`/api/v1/games/${chatJob().gameId}/conversations/${record.id}/resume`, {
      method: 'POST',
      headers: as('owner'),
    });
    expect(response.status).toBe(202);
    expect(aiur.startHeldConversation).not.toHaveBeenCalled();
    expect(aiur.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      'original opening',
      record.messageId,
      expect.any(AbortSignal),
    );
    expect(aiur.releaseHeldConversation).toHaveBeenCalledOnce();
  }, 120_000);
  it('requires an editor and reuses the same held start for a retry', async () => {
    const { app, deps } = await makeChatApp();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const aiur = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
      workerThread: vi.fn(async (ticket: string, after: number) => ({
        issue_identifier: ticket,
        conversation_id: 'worker-thread',
        next_after: 2,
        head_pos: 2,
        observed_at: '2026-12-03T12:00:00Z',
        entries:
          after >= 2
            ? []
            : [
                {
                  pos: 1,
                  kind: 'operator_message',
                  role: 'operator',
                  text: 'secret bootstrap',
                  at: '2026-12-03T12:00:00Z',
                },
                { pos: 2, kind: 'message', role: 'assistant', text: 'I can help', at: '2026-12-03T12:00:01Z' },
              ],
      })),
    };
    deps.aiurClientForGame = async () => aiur as unknown as AiurClient;
    const url = `/api/v1/games/${chatJob().gameId}/conversations`;
    const body = JSON.stringify({ branchId: 'main', kind: 'edit', idempotencyKey: 'same-request', text: 'Hello' });
    const request = (user: 'owner' | 'player') =>
      app.request(url, { method: 'POST', headers: { ...as(user), 'content-type': 'application/json' }, body });
    expect((await request('player')).status).toBe(403);
    const first = await request('owner');
    expect(first.status).toBe(202);
    const firstJson = await first.json();
    const retry = await request('owner');
    expect(retry.status).toBe(202);
    expect(await retry.json()).toEqual(firstJson);
    expect(aiur.startHeldConversation).toHaveBeenCalledOnce();
    const history = await app.request(url, { headers: as('owner') });
    expect(history.status).toBe(200);
    expect(await history.json()).toMatchObject({ conversations: [{ id: firstJson.conversationId, kind: 'edit' }] });
    expect((await app.request(url, { headers: as('player') })).status).toBe(403);
    const reopened = await app.request(`${url}/${firstJson.conversationId}/messages`, { headers: as('owner') });
    expect(reopened.status).toBe(200);
    const reopenedBody = await reopened.json();
    expect(reopenedBody.messages).toMatchObject([
      { id: firstJson.messageId, text: 'Hello' },
      { actor: 'agent', text: 'I can help' },
    ]);
    expect(JSON.stringify(reopenedBody)).not.toContain('secret bootstrap');
    const reopenedAgain = await app.request(`${url}/${firstJson.conversationId}/messages`, { headers: as('owner') });
    const againBody = await reopenedAgain.json();
    expect(againBody.messages.filter((message: { actor: string }) => message.actor === 'agent')).toHaveLength(1);
    expect(aiur.workerThread.mock.calls[1]?.[1]).toBe(2);
    expect((await app.request(`${url}/${firstJson.conversationId}/messages`, { headers: as('sibling') })).status).toBe(
      403,
    );
    const followupId = 'm_00000000-0000-4000-8000-000000000001';
    const followupBody = JSON.stringify({ id: followupId, text: 'And another thing' });
    const followup = () =>
      app.request(`${url}/${firstJson.conversationId}/messages`, {
        method: 'POST',
        headers: { ...as('owner'), 'content-type': 'application/json' },
        body: followupBody,
      });
    expect((await followup()).status).toBe(202);
    expect((await followup()).status).toBe(202);
    expect(aiur.messageHeldConversation).toHaveBeenCalledTimes(4);
    expect(aiur.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      'And another thing',
      followupId,
      expect.any(AbortSignal),
    );
    const upload = await app.request(`${url}/${firstJson.conversationId}/attachments`, {
      method: 'POST',
      headers: { ...as('owner'), 'content-type': 'text/plain', 'x-file-name': 'note.txt' },
      body: 'private note',
    });
    expect(upload.status).toBe(201);
    const attachment = await upload.json();
    const attached = await app.request(`${url}/${firstJson.conversationId}/messages`, {
      method: 'POST',
      headers: { ...as('owner'), 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'm_00000000-0000-4000-8000-000000000002',
        text: 'See note',
        attachments: [attachment.id],
      }),
    });
    expect(attached.status).toBe(202);
    expect(aiur.messageHeldConversation.mock.calls[4]?.[1]).toMatch(/Bearer ngc1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    expect(aiur.messageHeldConversation).toHaveBeenNthCalledWith(
      5,
      'held-1',
      expect.stringContaining(`/attachments/${attachment.id}`),
      expect.stringMatching(/^context-v2:m_00000000-0000-4000-8000-000000000002:\d+$/),
      expect.any(AbortSignal),
    );
    expect(aiur.messageHeldConversation).toHaveBeenNthCalledWith(
      6,
      'held-1',
      'See note',
      'm_00000000-0000-4000-8000-000000000002',
      expect.any(AbortSignal),
    );
    const token = heldContextToken(deps, firstJson.conversationId, chatJob().gameId);
    const privateFile = await app.request(
      `/internal/agent-conversations/${firstJson.conversationId}/attachments/${attachment.id}`,
      {
        headers: { authorization: `Bearer ${token}` },
      },
    );
    expect(privateFile.status).toBe(200);
    expect(await privateFile.text()).toBe('private note');
    const reads = aiur.workerThread.mock.calls.length;
    const localHistory = await app.request(`${url}/${firstJson.conversationId}/messages?since=0&sync=false`, {
      headers: as('owner'),
    });
    expect(localHistory.status).toBe(200);
    expect(aiur.workerThread).toHaveBeenCalledTimes(reads);
  });
});
