import type { AiurClient } from '@ogm/aiur-client';
import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { listSince } from '../../src/build-chat/store.js';
import { createChatJobDirectory } from '../../src/build-chat/job-directory.js';
import { writeLimits } from '../../src/energy/store.js';
import {
  buildBriefing,
  clearVoiceWaitingOn,
  editAdmissionKey,
  type VoiceTarget,
} from '../../src/voice/briefing-push.js';
import { gameDrafts } from '../../src/new-game/drafts.js';
import { allowJobCreate } from '../../src/jobs/rate-limit.js';
import { ids, NOW } from '../budget/fixture.js';
import { worked } from './access-fixture.js';
import { makeApp } from '../helpers.js';

const SECRET = 'voice-internal-secret-for-tests';
const defaults = { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'America/Los_Angeles' };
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
  session_id: 'session-one',
  creator_id: ids.creator,
};

afterEach(() => {
  clearVoiceWaitingOn(scope);
  vi.restoreAllMocks();
});

async function setup() {
  const deps = worked();
  deps.config.voiceInternalSecret = SECRET;
  deps.db
    .update(schema.jobs)
    .set({ aiurRepo: 'owner/game', aiurIssueNumber: 7 })
    .where(eq(schema.jobs.id, ids.running))
    .run();
  const message = vi.fn().mockResolvedValue({ request_id: 'message-one' });
  deps.aiurClientForGame = async () => ({ message }) as unknown as AiurClient;
  const { app } = await makeApp(deps);
  const request = (target: VoiceTarget, text: string, idempotencyKey = 'voice-one', secret = SECRET) =>
    app.request('/internal/voice/instruct', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ogm-internal': secret },
      body: JSON.stringify({ target, text, idempotency_key: idempotencyKey, kind: 'instruct' }),
    });
  return { deps, message, request };
}

describe('POST /internal/voice/instruct', () => {
  it('resumes a voice opening after a release failure', async () => {
    const { deps, request } = await setup();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', ids.game);
    const client = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({}),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000098',
    };
    expect(await (await request(target, 'Hello there')).json()).toMatchObject({ status: 'failed' });
    expect(await (await request(target, 'Hello there')).json()).toMatchObject({ status: 'delivered' });
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
    expect(client.releaseHeldConversation).toHaveBeenCalledTimes(2);
  }, 120_000);

  it('routes an unpinned legacy edit session to its existing job', async () => {
    const { deps, message, request } = await setup();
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
    deps.registry.chatJobs = {
      get: async () => ({
        jobId: ids.running,
        gameId: ids.game,
        familyId: ids.family,
        ownerId: ids.creator,
        kind: 'feature',
        state: 'running',
        aiur: { daemonSlug: 'game', ticket: '7' },
      }),
      active: async () => [],
    };
    deps.registry.aiurClientFor = async () => ({ message }) as unknown as AiurClient;
    expect(await (await request(target, 'Continue the old build')).json()).toMatchObject({ status: 'delivered' });
    expect(message).toHaveBeenCalled();
  }, 120_000);
  it('starts a private editor conversation from a voice instruction without a build job', async () => {
    const { deps, request } = await setup();
    deps.sqlite.prepare('UPDATE games SET github_path = ? WHERE id = ?').run('games/example', ids.game);
    const client = {
      startHeldConversation: vi.fn(async () => ({ conversation_id: 'held-1', ticket: '42' })),
      setSpendCap: vi.fn(async (_ticket: string, amount: string) => ({ cap_amount: amount, state: 'active' as const })),
      messageHeldConversation: vi.fn(async () => ({ request_id: '1' })),
      releaseHeldConversation: vi.fn(async () => ({})),
    };
    deps.aiurClientForGame = async () => client as unknown as AiurClient;
    const count = deps.db.select().from(schema.jobs).all().length;
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000099',
    };
    expect(await (await request(target, 'Hello there')).json()).toMatchObject({ status: 'delivered' });
    expect(deps.db.select().from(schema.jobs).all()).toHaveLength(count);
    expect(client.startHeldConversation).toHaveBeenCalledOnce();
    expect(client.messageHeldConversation).toHaveBeenLastCalledWith(
      'held-1',
      'Hello there',
      expect.stringMatching(/^m_/),
      expect.any(AbortSignal),
    );
  }, 120_000);
  it('applies the job creation rate limit to voice edit sessions', async () => {
    const { deps, request } = await setup();
    const before = deps.db.select().from(schema.jobs).all().length;
    for (let i = 0; i < 10; i++) expect(allowJobCreate(deps, ids.creator)).toBe(true);
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000003',
    };
    const response = await request(target, 'Add a bridge');
    expect(await response.json()).toMatchObject({ status: 'needs_choice' });
    expect(deps.db.select().from(schema.jobs).all()).toHaveLength(before);
  }, 120_000);
  it('refuses a voice instruction after family capability is downgraded', async () => {
    const { deps, message, request } = await setup();
    deps.db
      .update(schema.familyMembers)
      .set({ capability: 'player' })
      .where(eq(schema.familyMembers.userId, ids.creator))
      .run();
    expect((await request(build, 'Make the door red')).status).toBe(403);
    expect(message).not.toHaveBeenCalled();
  });
  it('refuses a voice instruction after the account is demoted to Player', async () => {
    const { deps, message, request } = await setup();
    deps.db
      .update(schema.allowedUsers)
      .set({ role: 'player' })
      .where(eq(schema.allowedUsers.email, 'c@example.test'))
      .run();
    const response = await request(build, 'Make the door red');
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'voice_access_revoked' });
    expect(message).not.toHaveBeenCalled();
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([]);
  });
  it('refuses a voice instruction after ownership changes', async () => {
    const { deps, message, request } = await setup();
    deps.db.update(schema.games).set({ ownerId: 'another-owner' }).where(eq(schema.games.id, ids.game)).run();
    const response = await request(build, 'Make the door red');
    expect(response.status).toBe(403);
    expect(message).not.toHaveBeenCalled();
  });
  it('allows an editor to instruct on the owner’s build, then rejects revoked access and demotion', async () => {
    const { deps, message, request } = await setup();
    const otherFamily = 'f_18000000-0000-4000-8000-000000000099';
    deps.db
      .insert(schema.families)
      .values({ id: otherFamily, name: 'Other', ownerUserId: ids.other, createdAt: NOW.toISOString() })
      .run();
    deps.db
      .update(schema.familyMembers)
      .set({ familyId: otherFamily })
      .where(eq(schema.familyMembers.userId, ids.other))
      .run();
    const target = { ...build, creator_id: ids.other } as VoiceTarget;
    deps.db
      .insert(schema.gameAccess)
      .values({
        gameId: ids.game,
        email: 'o@example.test',
        access: 'edit',
        updatedBy: ids.creator,
        updatedAt: NOW.toISOString(),
      })
      .run();
    expect((await request(target, 'First instruction', 'shared-one')).status).toBe(200);
    deps.db
      .update(schema.gameAccess)
      .set({ access: 'hide' })
      .where(eq(schema.gameAccess.email, 'o@example.test'))
      .run();
    expect((await request(target, 'After revoke', 'shared-two')).status).toBe(403);
    // A cached idempotency key must not bypass the check either.
    expect((await request(target, 'First instruction', 'shared-one')).status).toBe(403);
    deps.db
      .update(schema.gameAccess)
      .set({ access: 'edit' })
      .where(eq(schema.gameAccess.email, 'o@example.test'))
      .run();
    deps.db
      .update(schema.allowedUsers)
      .set({ role: 'player' })
      .where(eq(schema.allowedUsers.email, 'o@example.test'))
      .run();
    expect((await request(target, 'After demotion', 'shared-three')).status).toBe(403);
    expect(message).toHaveBeenCalledTimes(1);
  });
  it('does not report delivery when an edit instruction remains pending', async () => {
    const { deps, request } = await setup();
    const target: VoiceTarget = {
      kind: 'edit',
      game_id: ids.game,
      creator_id: ids.creator,
      session_id: '29000000-0000-4000-8000-000000000003',
      job_id: ids.running,
    };
    const response = await request(target, 'Make the door red');
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ status: 'failed' });
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([
      expect.objectContaining({ text: 'Make the door red', mirrorState: 'pending' }),
    ]);
  });
  it('posts a build instruction to Aiur and creator chat exactly once', async () => {
    const { deps, message, request } = await setup();

    const first = await request(build, 'Make the door red');
    const replay = await request(build, 'Make the door red');

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ delivery_id: expect.any(String), status: 'delivered' });
    expect(await replay.json()).toEqual({ delivery_id: expect.any(String), status: 'delivered' });
    expect(message).toHaveBeenCalledTimes(1);
    expect(message).toHaveBeenCalledWith('7', 'Make the door red', 'voice-one');
    expect(listSince(deps.sqlite, ids.running, 0)).toEqual([
      expect.objectContaining({ actor: 'creator', kind: 'text', text: 'Make the door red', aiurTicket: '7' }),
    ]);
  });

  it('rejects a wrong internal secret before delivery', async () => {
    const { message, request } = await setup();

    const response = await request(build, 'Make the door red', 'voice-wrong-secret', 'wrong');

    expect(response.status).toBe(401);
    expect(message).not.toHaveBeenCalled();
  });

  it('admits a scope draft and strips the later marker into an at-reset job', async () => {
    const { deps, request } = await setup();

    const first = await request(scope, '[later] Add lanterns', 'voice-later');
    const replay = await request(scope, '[later] Add lanterns', 'voice-later');

    expect(await first.json()).toEqual({ delivery_id: expect.any(String), status: 'queued_at_reset' });
    expect(await replay.json()).toEqual({ delivery_id: expect.any(String), status: 'queued_at_reset' });
    const jobs = deps.db.select().from(schema.jobs).where(eq(schema.jobs.idempotencyKey, 'voice:voice-later')).all();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ start: 'at_reset', state: 'queued' });
    expect(JSON.parse(jobs[0].plan)).toMatchObject({ title: 'Add lanterns', summary: 'Add lanterns' });
    const reservation = JSON.parse(jobs[0].reservation) as { amountMicroUsd: number; sizeClass: string };
    expect(reservation).toMatchObject({ amountMicroUsd: 4_000_000, sizeClass: 'medium' });
    expect(deps.db.select().from(schema.budgetLedger).where(eq(schema.budgetLedger.jobId, jobs[0].id)).all()).toEqual([
      expect.objectContaining({
        userId: ids.creator,
        kind: 'reservation',
        amountMicroUsd: reservation.amountMicroUsd,
        dayKey: expect.any(String),
      }),
    ]);
  });

  it('delivers voice instructions into a pre-Finish draft conversation', async () => {
    const { deps, message, request } = await setup();
    const client = { message } as unknown as AiurClient;
    deps.registry.chatJobs = createChatJobDirectory(deps.db);
    deps.registry.coreAiurClient = client;
    deps.registry.aiurClientFor = async () => client;
    const draft = gameDrafts.create(deps.db, {
      familyId: ids.family,
      creatorId: ids.creator,
      choices: {
        genre: 'Adventure',
        vibe: 'Cozy',
        family: 'smallscaleint',
        world: 'Sky islands',
        players: 'single',
        pov: 'iso',
      },

      at: new Date(NOW),
    });
    deps.db
      .insert(schema.draftBudget)
      .values({
        draftId: draft.id,
        familyId: ids.family,
        userId: ids.creator,
        capMicroUsd: 1_000_000,
        startedAt: NOW.toISOString(),
      })
      .run();
    gameDrafts.attachTicket(deps.db, draft.id, 'owner/instance', 42, NOW.toISOString());
    deps.db
      .insert(schema.gameDaemons)
      .values({
        slug: 'instance',
        repo: 'owner/instance',
        checkoutPath: '/games/instance',
        unit: 'instance',
        envFile: '/config/instance',
        port: 4101,
        status: 'running',
        createdAt: NOW.toISOString(),
      })
      .run();
    const target: VoiceTarget = {
      kind: 'scope',
      game_id: draft.id,
      session_id: draft.id,
      creator_id: ids.creator,
    };

    const first = await request(target, 'Add a nighttime bakery', 'voice-draft');
    const replay = await request(target, 'Add a nighttime bakery', 'voice-draft');

    expect(await first.json()).toEqual({ delivery_id: expect.any(String), status: 'delivered' });
    expect(await replay.json()).toEqual({ delivery_id: expect.any(String), status: 'delivered' });
    expect(message).toHaveBeenCalledTimes(1);
    expect(message).toHaveBeenCalledWith('42', 'Add a nighttime bakery', expect.any(String), expect.anything());
    expect(listSince(deps.sqlite, `draft:${draft.id}`, 0)).toEqual([
      expect.objectContaining({
        actor: 'creator',
        text: 'Add a nighttime bakery',
        mirrorState: 'sent',
        aiurTicket: '42',
      }),
    ]);
    expect(deps.db.select().from(schema.jobs).where(eq(schema.jobs.idempotencyKey, 'voice:voice-draft')).all()).toEqual(
      [],
    );
  });

  it('keeps a refused scope draft pending with the four next choices', async () => {
    const { deps, request } = await setup();
    deps.db
      .insert(schema.allowances)
      .values({ familyId: ids.family, userId: ids.creator, dailyMicroUsd: 3_000_000 })
      .run();

    const response = await request(scope, 'Add lanterns', 'voice-over-budget');

    expect(await response.json()).toEqual({ delivery_id: expect.any(String), status: 'needs_choice' });
    const briefing = await buildBriefing({ db: deps.db, defaults, now: () => NOW }, scope);
    expect(briefing.waiting_on).toBe("Doesn't fit today: trim, split, queue for 12:00 am, or ask an admin");
    expect(
      deps.db.select().from(schema.jobs).where(eq(schema.jobs.idempotencyKey, 'voice:voice-over-budget')).all(),
    ).toEqual([]);
  });

  it('says which Energy window a refused draft does not fit and offers only what admission offered', async () => {
    const { deps, request } = await setup();
    deps.db.insert(schema.allowances).values({ familyId: ids.family, userId: ids.creator, dailyMicroUsd: 1e9 }).run();
    writeLimits(deps.db, { day: null, week: 3_000_000, month: null, voice: null, images: null }, NOW);

    const response = await request(scope, 'Add lanterns', 'voice-over-energy');

    expect(await response.json()).toEqual({ delivery_id: expect.any(String), status: 'needs_choice' });
    const briefing = await buildBriefing({ db: deps.db, defaults, now: () => NOW }, scope);
    // The draft alone outgrows the weekly ceiling, so queueing for the reset would not help.
    expect(briefing.waiting_on).toMatch(/^Exceeds the overall build budget this week: resets .+, or ask an admin$/);
  });

  it('returns failed without caching it so confirmation can retry', async () => {
    const { message, request } = await setup();
    message.mockRejectedValueOnce(new Error('admission unavailable'));

    const failed = await request(build, 'Make the door red', 'voice-retry');
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      delivery_id: expect.any(String),
      status: 'failed',
    });
    expect(await (await request(build, 'Make the door red', 'voice-retry')).json()).toEqual({
      delivery_id: expect.any(String),
      status: 'delivered',
    });
    expect(message).toHaveBeenCalledTimes(2);
  });
});
