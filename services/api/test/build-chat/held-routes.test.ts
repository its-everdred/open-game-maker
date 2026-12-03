import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { as, chatJob, makeChatApp } from './setup.js';

describe('game conversation admission', () => {
  it('requires an editor and reuses the same held start for a retry', async () => {
    const { app, deps } = await makeChatApp();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
    const aiur = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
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
    expect(await reopened.json()).toMatchObject({ messages: [{ id: firstJson.messageId, text: 'Hello' }] });
    expect((await app.request(`${url}/${firstJson.conversationId}/messages`, { headers: as('sibling') })).status).toBe(
      403,
    );
    const followupBody = JSON.stringify({ id: 'm_followup', text: 'And another thing' });
    const followup = () =>
      app.request(`${url}/${firstJson.conversationId}/messages`, {
        method: 'POST',
        headers: { ...as('owner'), 'content-type': 'application/json' },
        body: followupBody,
      });
    expect((await followup()).status).toBe(202);
    expect((await followup()).status).toBe(202);
    expect(aiur.messageHeldConversation).toHaveBeenCalledTimes(3);
    expect(aiur.messageHeldConversation).toHaveBeenLastCalledWith('held-1', 'And another thing', 'm_followup');
  });
});
