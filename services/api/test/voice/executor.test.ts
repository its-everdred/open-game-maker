import type { AiurClient } from '@ogm/aiur-client';
import type { VoiceTarget } from '@ogm/contracts';
import { describe, expect, it, vi } from 'vitest';

import { buildBriefing } from '../../src/voice/briefing-push.js';
import { executorSession } from '../../src/voice/executor.js';
import { ids } from '../budget/fixture.js';
import { asUser, makeApp } from '../helpers.js';
import { worked } from './access-fixture.js';

const SECRET = 'voice-internal-secret-for-tests';
const defaults = { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'America/Los_Angeles' };
const target = { kind: 'executor', game_id: 'core', creator_id: ids.creator } as const;
const message = (pos: number, role: 'operator' | 'executor', text: string) => ({
  id: `pos_${pos}`,
  pos,
  role,
  text,
  attachments: [],
});

async function setup({ daemon = true } = {}) {
  const deps = worked();
  Object.assign(deps.config, {
    instanceOwnerId: ids.creator,
    voiceInternalSecret: SECRET,
    voiceTokenSecret: 'ogm-test-secret-0123456789abcdef0123',
    voiceWsUrl: 'wss://voice.example.test/ws/voice',
  });
  const sendExecutorThreadMessage = vi.fn().mockResolvedValue(message(9, 'operator', 'x'));
  const executorThreadMessages = vi.fn().mockResolvedValue({
    messages: [message(1, 'executor', 'Blobs is live.'), message(2, 'operator', 'Thanks')],
    next_after: 2,
    queued: [],
  });
  deps.registry.coreAiurClient = daemon
    ? ({ sendExecutorThreadMessage, executorThreadMessages } as unknown as AiurClient)
    : null;
  const { app } = await makeApp(deps);
  const post = (path: string, body: unknown, headers: Record<string, string>) =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const internal = (path: string, body: unknown) => post(path, body, { 'x-ogm-internal': SECRET });
  return { deps, sendExecutorThreadMessage, executorThreadMessages, post, internal };
}

// Kevin, 2026-12-11 (#2490): "close the loop on being able to chat with text, one-way voice, and two-way voice in the
// app". The Executor thread is his alone, so voice to it is too.
describe('voice with the Executor thread (#2490)', () => {
  it('mints voice and dictation tokens only for the instance owner', async () => {
    const { post } = await setup();
    expect((await post('/api/v1/voice/token', { target }, asUser(ids.creator))).status).toBe(200);
    expect((await post('/api/v1/voice/dictation-token', { target }, asUser(ids.creator))).status).toBe(200);
    const other = { ...target, creator_id: ids.other };
    expect((await post('/api/v1/voice/token', { target: other }, asUser(ids.other))).status).toBe(403);
  });

  // Without a core daemon nothing can carry the call's outcome, so the composer must say voice is unavailable.
  it('refuses a token when no core daemon is attached', async () => {
    const { post } = await setup({ daemon: false });
    expect((await post('/api/v1/voice/token', { target }, asUser(ids.creator))).status).toBe(503);
  });

  it('sends a confirmed instruction into the thread once per idempotency key', async () => {
    const { sendExecutorThreadMessage, internal } = await setup();
    const instruct = (creator = ids.creator) =>
      internal('/internal/voice/instruct', {
        target: { ...target, creator_id: creator },
        text: 'Ship the chat bar',
        idempotency_key: 'voice-one',
        kind: 'instruct',
      });
    expect(await (await instruct()).json()).toMatchObject({ status: 'delivered' });
    expect(await (await instruct()).json()).toMatchObject({ status: 'delivered' });
    // The API's delivery cache answers the retry; aiur would dedupe on the same request id anyway.
    const ids0 = sendExecutorThreadMessage.mock.calls.map(([sent]) => sent.client_request_id);
    expect(new Set(ids0).size).toBe(1);
    expect(sendExecutorThreadMessage.mock.calls[0]![0].text).toBe(
      'Ship the chat bar\n\n[Sent from Open Game Maker: two-way voice]',
    );
    expect((await instruct(ids.other)).status).toBe(403);
  });

  it('keeps no transcript of the call', async () => {
    const { internal } = await setup();
    const response = await internal('/internal/voice/transcript', {
      target,
      conversation_id: 'conversation-one',
      turn_id: 'user-1',
      actor: 'creator',
      text: 'What is running?',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ inserted: false });
  });

  // The voice agent speaks the Executor's replies: it is briefed with the newest ones, never the owner's own words.
  it("briefs the voice agent with the Executor's latest replies", async () => {
    const { deps, executorThreadMessages } = await setup();
    const brief = () =>
      buildBriefing(
        { db: deps.db, defaults, instanceOwnerId: ids.creator, executorSession: () => executorSession(deps) },
        target as VoiceTarget,
      );
    expect(await brief()).toMatchObject({
      target_key: `executor:${ids.creator}`,
      summary: 'The Executor',
      extra: expect.arrayContaining([{ title: 'Latest Executor replies', text: 'Blobs is live.' }]),
    });
    executorThreadMessages.mockResolvedValueOnce({
      messages: [message(3, 'executor', 'The bar is in review.')],
      next_after: 3,
      queued: [],
    });
    const next = await brief();
    expect(executorThreadMessages).toHaveBeenLastCalledWith(2, 100, expect.any(AbortSignal));
    expect(next.extra).toContainEqual({
      title: 'Latest Executor replies',
      text: 'Blobs is live.\n\nThe bar is in review.',
    });
  });
});
