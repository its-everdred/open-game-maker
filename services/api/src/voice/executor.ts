import { createHash } from 'node:crypto';

import type { AiurClient } from '@ogm/aiur-client';

import { HttpError } from '../app/errors.js';
import type { AppDeps } from '../app/types.js';
import { coreDaemon } from '../commands/core.js';

// Two-way voice with the Executor (#2490): the owner's one thread on the core daemon, as the in-app thread reaches it.
export function executorClient(deps: AppDeps): AiurClient {
  const found = coreDaemon(deps, 'core');
  if (!found) throw new HttpError(503, 'core_daemon_unavailable');
  return found.client;
}

// A confirmed spoken instruction goes into the thread as the owner's message, so it shows there as sent. The request id
// comes from the voice host's idempotency key, so a retried delivery is the same message to aiur.
export async function deliverExecutorInstruction(
  deps: AppDeps,
  text: string,
  idempotencyKey: string,
): Promise<'delivered'> {
  const id = createHash('sha256').update(`executor:${idempotencyKey}`).digest('hex').slice(0, 40);
  await executorClient(deps).sendExecutorThreadMessage(
    { text: `${text}\n\n[Sent from Open Game Maker: two-way voice]`, client_request_id: `ogm:voice:${id}` },
    AbortSignal.timeout(15000),
  );
  return 'delivered';
}

const PAGE_LIMIT = 100;
const KEEP = 5;
// The briefing re-reads the thread every 30 s; only messages after the last read are fetched.
const seen = new WeakMap<AiurClient, { after: number; replies: string[] }>();

// What the voice agent knows about the thread: the Executor's latest replies, newest last, so it can read them out.
export async function executorSession(deps: AppDeps): Promise<{ replies: string[] }> {
  const client = executorClient(deps);
  const state = seen.get(client) ?? { after: 0, replies: [] };
  for (;;) {
    const page = await client.executorThreadMessages(state.after, PAGE_LIMIT, AbortSignal.timeout(10000));
    for (const message of page.messages)
      if (message.role === 'executor' && message.text.trim()) state.replies.push(message.text.trim());
    state.replies = state.replies.slice(-KEEP);
    const done = page.messages.length < PAGE_LIMIT || page.next_after <= state.after;
    state.after = Math.max(state.after, page.next_after);
    if (done) break;
  }
  seen.set(client, state);
  return { replies: [...state.replies] };
}
