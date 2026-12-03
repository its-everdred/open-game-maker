import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';

import { listSince } from '../../src/build-chat/store.js';
import { gameDrafts } from '../../src/new-game/drafts.js';
import { scopeSessions } from '../../src/scope/store.js';
import { buildBriefing, editAdmissionKey, type VoiceTarget } from '../../src/voice/briefing-push.js';
import { ids } from '../budget/fixture.js';
import { worked } from './access-fixture.js';
import { makeApp } from '../helpers.js';

const SECRET = 'voice-internal-secret-for-tests';
const build: VoiceTarget = {
  kind: 'build',
  game_id: ids.game,
  job_id: ids.running,
  ticket: '7',
  creator_id: ids.creator,
};
const scope: VoiceTarget = {
  kind: 'scope',
  game_id: ids.game,
  session_id: 's_28000000-0000-4000-8000-000000000001',
  creator_id: ids.creator,
};

async function setup() {
  const deps = worked();
  deps.config.voiceInternalSecret = SECRET;
  deps.db
    .update(schema.jobs)
    .set({ aiurRepo: 'owner/game', aiurIssueNumber: 7 })
    .where(eq(schema.jobs.id, ids.running))
    .run();
  scopeSessions.create(deps.db, {
    id: scope.session_id,
    gameId: ids.game,
    creatorId: ids.creator,
    jobId: ids.running,
    choices: {
      genre: 'platformer',
      vibe: 'cozy',
      family: 'chunky-low-poly',
      world: 'cavern',
      players: 'single',
      pov: 'side-on',
    },
    at: new Date().toISOString(),
  });
  const { app } = await makeApp(deps);
  const request = (
    target: VoiceTarget,
    actor: 'creator' | 'agent',
    text: string,
    turnId = 'turn-one',
    secret = SECRET,
    conversationId = 'conversation-one',
  ) =>
    app.request('/internal/voice/transcript', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ogm-internal': secret },
      body: JSON.stringify({
        target,
        conversation_id: conversationId,
        turn_id: turnId,
        actor,
        text,
      }),
    });
  return { deps, request };
}

describe('POST /internal/voice/transcript', () => {
  it('records an unpinned legacy edit transcript on the existing job', async () => {
    const { deps, request } = await setup();
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000097',
    };
    deps.db
      .update(schema.jobs)
      .set({ idempotencyKey: editAdmissionKey(target) })
      .where(eq(schema.jobs.id, ids.running))
      .run();
    expect((await request(target, 'creator', 'Continue the old build')).status).toBe(200);
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([
      expect.objectContaining({ text: 'Continue the old build' }),
    ]);
    expect(deps.sqlite.prepare('SELECT COUNT(*) AS count FROM agent_conversations').get()).toMatchObject({ count: 0 });
  }, 120_000);
  it('rejects a transcript from a downgraded creator session', async () => {
    const { deps, request } = await setup();
    deps.db
      .update(schema.allowedUsers)
      .set({ role: 'player' })
      .where(eq(schema.allowedUsers.email, 'c@example.test'))
      .run();
    const response = await request(build, 'creator', 'make a change');
    expect(response.status).not.toBe(200);
    expect(listSince(deps.sqlite, ids.running, 0)).toHaveLength(0);
  });
  it('starts one private conversation from the original spoken turn and keeps both sides', async () => {
    const { deps, request } = await setup();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', ids.game);
    const aiur = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    deps.aiurClientForGame = async () => aiur as unknown as AiurClient;
    const jobCount = deps.db.select().from(schema.jobs).all().length;
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000001',
    };
    const first = await request(target, 'creator', 'Make the bridge wider', 'edit-user-1');
    const firstReceipt = await first.json();
    const replay = await request(target, 'creator', 'Make the bridge wider', 'edit-user-1');
    const reply = await request(target, 'agent', 'I can do that.', 'edit-agent-1');
    expect(first.status).toBe(200);
    expect(await replay.json()).toMatchObject({ inserted: false });
    expect(reply.status).toBe(200);
    const conversation = deps.sqlite
      .prepare('SELECT id, message_id AS messageId FROM agent_conversations WHERE creator_id = ?')
      .get(ids.creator) as { id: string; messageId: string };
    expect(firstReceipt.message_id).toBe(conversation.messageId);
    expect(listSince(deps.sqlite, conversation.id, 0)[0]?.at).toEqual(expect.any(String));
    expect(deps.db.select().from(schema.jobs).all()).toHaveLength(jobCount);
    expect(aiur.startHeldConversation).toHaveBeenCalledOnce();
    expect(aiur.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      'Make the bridge wider',
      conversation.messageId,
      expect.any(AbortSignal),
    );
    expect(listSince(deps.sqlite, conversation.id, 0).map(({ text }) => text)).toEqual([
      'Make the bridge wider',
      'I can do that.',
    ]);
    const briefing = await buildBriefing(
      { db: deps.db, sqlite: deps.sqlite, defaults: { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'UTC' } },
      { ...target, job_id: conversation.id },
    );
    expect(briefing.extra).toContainEqual(
      expect.objectContaining({ title: 'Conversation', text: expect.stringContaining('Make the bridge wider') }),
    );
    const other = await buildBriefing(
      { db: deps.db, sqlite: deps.sqlite, defaults: { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'UTC' } },
      { ...target, creator_id: ids.other, job_id: conversation.id },
    );
    expect(other.extra).not.toContainEqual(expect.objectContaining({ title: 'Conversation' }));
  });

  it('preserves a long opening turn without truncating the source', async () => {
    const { deps, request } = await setup();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', ids.game);
    const aiur = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    deps.aiurClientForGame = async () => aiur as unknown as AiurClient;
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000002',
    };
    const text = 'x'.repeat(5000);
    expect((await request(target, 'creator', text)).status).toBe(200);
    const conversation = deps.sqlite
      .prepare('SELECT id FROM agent_conversations WHERE creator_id = ?')
      .get(ids.creator) as { id: string };
    expect(listSince(deps.sqlite, conversation.id, 0)[0]!.text).toBe(text);
    expect(aiur.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      text,
      expect.stringMatching(/^m_/),
      expect.any(AbortSignal),
    );
  });

  it('does not claim a lost held-start response was delivered or create a second worker', async () => {
    const { deps, request } = await setup();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', ids.game);
    const startHeldConversation = vi.fn().mockRejectedValue(new Error('connection lost'));
    deps.aiurClientForGame = async () => ({ startHeldConversation }) as unknown as AiurClient;
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000055',
    };
    expect((await request(target, 'creator', 'Hello', 'lost')).status).not.toBe(200);
    expect((await request(target, 'creator', 'Hello', 'lost')).status).not.toBe(200);
    expect(startHeldConversation).toHaveBeenCalledOnce();
  });
  it('appends final creator and agent build turns exactly once without Aiur mirroring', async () => {
    const { deps, request } = await setup();

    const creator = await request(build, 'creator', 'Make the bridge wider', 'user-1');
    const replay = await request(build, 'creator', 'Make the bridge wider', 'user-1');
    const agent = await request(build, 'agent', 'I can widen the bridge.', 'agent-1');

    expect(creator.status).toBe(200);
    expect(await creator.json()).toMatchObject({ message_id: expect.stringMatching(/^m_/), inserted: true });
    expect(await replay.json()).toMatchObject({ message_id: expect.stringMatching(/^m_/), inserted: false });
    expect(await agent.json()).toMatchObject({ message_id: expect.stringMatching(/^m_/), inserted: true });
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([
      expect.objectContaining({
        actor: 'creator',
        kind: 'text',
        text: 'Make the bridge wider',
        aiurTicket: null,
        mirrorState: null,
      }),
      expect.objectContaining({
        actor: 'agent',
        kind: 'text',
        text: 'I can widen the bridge.',
        aiurTicket: null,
        mirrorState: null,
      }),
    ]);
  });

  it('routes a scope turn to the scope session chat job', async () => {
    const { deps, request } = await setup();

    const response = await request(scope, 'agent', 'A cozy cavern platformer sounds good.');

    expect(response.status).toBe(200);
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([
      expect.objectContaining({ actor: 'agent', text: 'A cozy cavern platformer sounds good.' }),
    ]);
  });

  it('routes pre-Finish draft dictation to its temporary chat without a game row', async () => {
    const { deps, request } = await setup();
    const draft = gameDrafts.create(deps.db, {
      familyId: ids.family,
      creatorId: ids.creator,
      choices: {
        genre: 'platformer',
        vibe: 'cozy',
        family: 'chunky-low-poly',
        world: 'cavern',
        players: 'single',
        pov: 'side-on',
      },
    });
    gameDrafts.attachTicket(deps.db, draft.id, 'owner/instance', 42);
    const target: VoiceTarget = {
      kind: 'scope',
      game_id: draft.id,
      session_id: draft.id,
      creator_id: ids.creator,
    };

    const response = await request(target, 'creator', 'Make it a moonlit cavern', 'draft-user-1');

    expect(response.status).toBe(200);
    expect(listSince(deps.sqlite, `draft:${draft.id}`, 0)).toEqual([
      expect.objectContaining({ actor: 'creator', text: 'Make it a moonlit cavern' }),
    ]);
    expect(deps.db.select().from(schema.games).all()).toHaveLength(1); // only the fixture game exists
  });

  it('keeps structured idempotency fields distinct when identifiers contain separators', async () => {
    const { deps, request } = await setup();

    const first = await request(build, 'creator', 'First', 'y:agent:z', SECRET, 'x');
    const second = await request(build, 'agent', 'Second', 'z', SECRET, 'x:creator:y');

    expect(await first.json()).toMatchObject({ inserted: true });
    expect(await second.json()).toMatchObject({ inserted: true });
    expect(listSince(deps.sqlite, ids.running, 0).map(({ text }) => text)).toEqual(['First', 'Second']);
  });

  it('rejects a wrong internal secret before writing chat', async () => {
    const { deps, request } = await setup();

    const response = await request(build, 'creator', 'secret', 'user-2', 'wrong');

    expect(response.status).toBe(401);
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([]);
  });

  it('rejects stale or forged build and scope targets', async () => {
    const { deps, request } = await setup();
    const forgedBuild = { ...build, creator_id: ids.other };
    const forgedScope = { ...scope, session_id: 'missing' };

    expect((await request(forgedBuild, 'creator', 'no', 'user-3')).status).toBe(403);
    expect((await request(forgedScope, 'agent', 'no', 'agent-3')).status).toBe(404);
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([]);
  });

  it('rejects empty or oversized transcript fields', async () => {
    const { deps, request } = await setup();

    expect((await request(build, 'creator', ' ')).status).toBe(400);
    expect((await request(build, 'creator', 'x'.repeat(8_001))).status).toBe(400);
    expect((await request(build, 'creator', 'ok', 'x'.repeat(129))).status).toBe(400);
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([]);
  });
});
