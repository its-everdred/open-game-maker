import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { createHeldNotifier } from '../../src/build-chat/held-notifications.js';
import { listNotifications } from '../../src/notify/store.js';
import { as, chatJob, makeChatApp, users } from './setup.js';

vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => ({ userId: 'creator' }) }));

describe.each(['edit', 'repair'] as const)('%s conversation lifecycle', (kind) => {
  it('starts, receives a reply while closed, and restores it when reopened', async () => {
    const { app, deps } = await makeChatApp();
    const gameId = chatJob().gameId;
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', gameId);
    if (kind === 'repair') {
      deps.sqlite
        .prepare(
          `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, reporter_type, created_at)
        VALUES ('report-1', ?, 'build', 'sig', 'stored', 'wrong_behaviour', ?, 'creator', '2026-12-03T00:00:00.000Z')`,
        )
        .run(gameId, users.owner.userId);
    }
    const aiur = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
      workerThread: vi.fn(async (_ticket: string, after: number) => ({
        issue_identifier: '42',
        conversation_id: 'worker',
        head_pos: 1,
        next_after: 1,
        observed_at: '2026-12-03T12:00:00Z',
        entries: after
          ? []
          : [{ pos: 1, kind: 'message', role: 'assistant', text: 'I can help', at: '2026-12-03T12:00:00Z' }],
      })),
    };
    deps.aiurClientForGame = async () => aiur as unknown as AiurClient;
    const url = `/api/v1/games/${gameId}/conversations`;
    const opening = kind === 'edit' ? 'Add a tree' : 'The game froze';
    const response = await app.request(url, {
      method: 'POST',
      headers: { ...as('owner'), 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: 'main',
        kind,
        idempotencyKey: kind,
        text: opening,
        ...(kind === 'repair' ? { reportId: 'report-1' } : {}),
      }),
    });
    expect(response.status).toBe(202);
    const { conversationId } = await response.json();
    expect(aiur.releaseHeldConversation).toHaveBeenCalledOnce();
    expect(aiur.messageHeldConversation.mock.calls.some((call) => call[1] === opening)).toBe(true);
    if (kind === 'repair') expect(aiur.messageHeldConversation.mock.calls[0]?.[1]).toContain('gm-repair');
    const deliver = vi.fn(async () => {});
    await createHeldNotifier(deps, deliver)();
    expect(deliver).toHaveBeenCalledOnce();
    expect(listNotifications(deps.sqlite, users.owner.userId, {})).toEqual([
      expect.objectContaining({ kind: 'conversation.reply' }),
    ]);
    const reopened = await app.request(`${url}/${conversationId}/messages?since=0&sync=false`, {
      headers: as('owner'),
    });
    expect(reopened.status).toBe(200);
    expect(await reopened.json()).toMatchObject({
      messages: expect.arrayContaining([
        expect.objectContaining({ text: opening }),
        expect.objectContaining({ actor: 'agent', text: 'I can help' }),
      ]),
    });
  }, 120_000);
});
