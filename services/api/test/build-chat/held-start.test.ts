import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { beginHeldConversation } from '../../src/build-chat/held-start.js';
import { chatJob, makeChatDeps, users } from './setup.js';

vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => ({ userId: 'creator' }) }));

function setup() {
  const deps = makeChatDeps();
  deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', chatJob().gameId);
  const client = {
    startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
    setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
    messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
    releaseHeldConversation: vi.fn(async () => ({})),
  };
  deps.aiurClientForGame = async () => client as unknown as AiurClient;
  return { deps, client };
}
const input = {
  gameId: chatJob().gameId,
  branchId: 'main',
  kind: 'edit' as const,
  idempotencyKey: 'request-1',
  text: 'exact words',
};

describe('private conversation start', () => {
  it('reserves the cap and privately delivers scoped context and exact words before release', async () => {
    const { deps, client } = setup();
    const result = await beginHeldConversation(deps, users.owner, input);
    expect(client.startHeldConversation).toHaveBeenCalledWith(
      `ogm:conversation:${result.conversationId}`,
      expect.any(AbortSignal),
    );
    expect(client.setSpendCap).toHaveBeenCalledOnce();
    expect(client.messageHeldConversation).toHaveBeenCalledTimes(2);
    const [context, source] = client.messageHeldConversation.mock.calls;
    expect(context?.[1]).toContain(`/internal/agent-conversations/${result.conversationId}`);
    expect(context?.[1]).toContain(`${deps.config.publicOrigin}/internal/agent-conversations/`);
    expect(context?.[1]).toContain('games/example');
    expect(source?.[1]).toBe('exact words');
    expect(source?.[2]).toBe(result.messageId);
    expect(client.releaseHeldConversation).toHaveBeenCalledOnce();
  });

  it('uses the same scoped context message when retrying an unknown delivery within an hour', async () => {
    const { deps, client } = setup();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    client.messageHeldConversation.mockResolvedValueOnce({ request_id: '', warning: 'outcome_unknown' } as never);
    await expect(beginHeldConversation(deps, users.owner, input)).rejects.toThrow('message_delivery_unknown');
    clock.mockReturnValue(1_800_000_002_000);
    await beginHeldConversation(deps, users.owner, input);
    expect(client.messageHeldConversation.mock.calls[1]?.slice(0, 3)).toEqual(
      client.messageHeldConversation.mock.calls[0]?.slice(0, 3),
    );
    clock.mockRestore();
  });

  it('rejects a player before any Aiur call', async () => {
    const { deps, client } = setup();
    await expect(beginHeldConversation(deps, users.player, input)).rejects.toMatchObject({ status: 403 });
    expect(client.startHeldConversation).not.toHaveBeenCalled();
  });

  it('rejects an unapproved Player report even for an editor', async () => {
    const { deps, client } = setup();
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, approval, reporter_type, created_at) VALUES ('r1', ?, 'build', 'sig', 'stored', 'wrong_behaviour', 'player', 'pending', 'player', '2026-12-03T00:00:00.000Z')`,
      )
      .run(input.gameId);
    await expect(
      beginHeldConversation(deps, users.owner, { ...input, kind: 'repair', reportId: 'r1' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(client.startHeldConversation).not.toHaveBeenCalled();
  });

  it('does not treat legacy reports without approval metadata as editor reports', async () => {
    const { deps, client } = setup();
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, created_at) VALUES ('old', ?, 'build', 'sig', 'stored', 'wrong_behaviour', 'player', '2026-11-01T00:00:00.000Z')`,
      )
      .run(input.gameId);
    await expect(
      beginHeldConversation(deps, users.owner, { ...input, kind: 'repair', reportId: 'old' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(client.startHeldConversation).not.toHaveBeenCalled();
  });

  it('starts repair for the editor’s own identified report', async () => {
    const { deps, client } = setup();
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, reporter_type, created_at) VALUES ('own', ?, 'build', 'sig', 'stored', 'wrong_behaviour', ?, 'creator', '2026-12-03T00:00:00.000Z')`,
      )
      .run(input.gameId, users.owner.userId);
    await beginHeldConversation(deps, users.owner, { ...input, kind: 'repair', reportId: 'own' });
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
    expect(client.messageHeldConversation.mock.calls[0]?.[1]).toContain('gm-repair');
  });
});
