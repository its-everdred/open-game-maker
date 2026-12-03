import { describe, expect, it } from 'vitest';
import { reserveHeldConversation } from '../../src/build-chat/held-budget.js';
import { allowanceRemaining } from '../../src/budget/allowance.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const input = {
  gameId: chatJob().gameId,
  familyId: users.owner.familyId,
  creatorId: users.owner.userId,
  branchId: 'main',
  kind: 'edit' as const,
  idempotencyKey: 'edit-1',
  text: 'hello',
};
const defaults = { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'UTC' };
const at = new Date('2026-12-03T12:00:00.000Z');

describe('held conversation budget', () => {
  it('reserves once before any worker start and charges the existing allowance', () => {
    const deps = makeChatDeps();
    const before = allowanceRemaining({
      db: deps.db,
      familyId: input.familyId,
      userId: input.creatorId,
      now: at,
      defaults,
    }).remainingMicroUsd;
    const first = reserveHeldConversation(deps, input, defaults, at);
    const second = reserveHeldConversation(deps, input, defaults, at);
    expect(second).toEqual(first);
    expect(first.capMicroUsd).toBeGreaterThan(0);
    expect(
      allowanceRemaining({ db: deps.db, familyId: input.familyId, userId: input.creatorId, now: at, defaults })
        .remainingMicroUsd,
    ).toBe(before - first.capMicroUsd);
    expect(deps.sqlite.prepare('SELECT count(*) AS n FROM draft_budget').get()).toEqual({ n: 1 });
  });

  it('rolls back the conversation and message when the allowance is insufficient', () => {
    const deps = makeChatDeps();
    const low = { ...defaults, dailyAllowanceMicroUsd: 0, defaultAllowanceConfigured: true };
    expect(() => reserveHeldConversation(deps, input, low, at)).toThrow();
    expect(deps.sqlite.prepare('SELECT count(*) AS n FROM agent_conversations').get()).toEqual({ n: 0 });
    expect(deps.sqlite.prepare('SELECT count(*) AS n FROM build_chat_messages').get()).toEqual({ n: 0 });
  });
});
