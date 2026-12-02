import { expect, it, vi } from 'vitest';
import { schema } from '@ogm/db';
import { dispatchRework, reworkMarker } from '../../src/review-rounds/rework.js';
import { answerRound, getRound, postRound } from '../../src/review-rounds/store.js';
import { GAME, seedDesignGame } from '../design-decisions/fixtures.js';
import { makeDeps } from '../helpers.js';

it('persists intent before dispatch and finds the marker after an indeterminate call', async () => {
  const deps = makeDeps();
  seedDesignGame(deps);
  postRound(deps.db, {
    id: 'round-1',
    gameId: GAME,
    track: 'art',
    phase: 'concept',
    category: 'art',
    round: 1,
    ticket: '42',
    sha: 'a'.repeat(40),
    media: '[]',
    postedAt: '2026-01-01T00:00:00Z',
  });
  answerRound(deps.db, GAME, 'round-1', {
    verdict: 'needs_work',
    notes: '  Please fix\nthis.  ',
    source: 'preview',
    at: '2026-01-01T01:00:00Z',
  });
  const round = getRound(deps.db, GAME, 'round-1')!;
  let queued = false;
  let started = false;
  const findMarker = vi.fn(async () => (queued ? { runId: started ? 'run-1' : null } : null));
  const rework = vi.fn(async (_ticket: string, reason: string) => {
    expect(deps.db.select().from(schema.reviewDispatchIntents).get()).toMatchObject({
      roundId: 'round-1',
      ticket: '42',
      state: 'dispatching',
    });
    expect(reason).toBe(
      `${reworkMarker('round-1')}\n  Please fix\nthis.  \nReview round: round-1\nRe-review: required. Implement the changes and post a new review round.\n<!-- gm-review-end -->`,
    );
    if (!queued) {
      queued = true;
      throw new Error('response lost');
    }
  });
  const delivery = { findMarker, rework };
  const now = () => '2026-01-01T02:00:00Z';
  await expect(dispatchRework(deps.db, round, delivery, now)).rejects.toThrow('response lost');
  started = true;
  expect(await dispatchRework(deps.db, round, delivery, now)).toBe('consumed');
  expect(await dispatchRework(deps.db, round, delivery, now)).toBe('consumed');
  expect(rework).toHaveBeenCalledTimes(2);
  expect(getRound(deps.db, GAME, 'round-1')?.consumedByRun).toBe('run-1');
});

it('does not redispatch a confirmed request when turn lookup fails', async () => {
  const deps = makeDeps();
  seedDesignGame(deps);
  postRound(deps.db, {
    id: 'r',
    gameId: GAME,
    track: 'art',
    phase: 'concept',
    category: 'art',
    round: 1,
    ticket: '42',
    sha: 'a'.repeat(40),
    media: '[]',
    postedAt: '2026-01-01T00:00:00Z',
  });
  answerRound(deps.db, GAME, 'r', {
    verdict: 'needs_work',
    notes: null,
    source: 'preview',
    at: '2026-01-01T01:00:00Z',
  });
  const rework = vi.fn();
  await expect(
    dispatchRework(
      deps.db,
      getRound(deps.db, GAME, 'r')!,
      { rework, findMarker: vi.fn().mockRejectedValue(new Error('offline')) },
      () => 'now',
    ),
  ).rejects.toThrow('offline');
  expect(rework).toHaveBeenCalledOnce();
  await expect(
    dispatchRework(
      deps.db,
      getRound(deps.db, GAME, 'r')!,
      { rework, findMarker: vi.fn().mockRejectedValue(new Error('offline')) },
      () => 'now',
    ),
  ).rejects.toThrow('offline');
  expect(rework).toHaveBeenCalledOnce();
});

it('stores and delivers an unchecked re-review choice', async () => {
  const deps = makeDeps();
  seedDesignGame(deps);
  postRound(deps.db, {
    id: 'flagged',
    gameId: GAME,
    track: 'art',
    phase: 'concept',
    category: 'art',
    round: 1,
    ticket: '42',
    sha: 'a'.repeat(40),
    media: '[]',
    postedAt: '2026-01-01',
  });
  expect(
    answerRound(deps.db, GAME, 'flagged', {
      verdict: 'needs_work',
      notes: 'Make it blue',
      reReview: false,
      source: 'command',
      at: '2026-01-02',
    }),
  ).toBe(true);
  const round = getRound(deps.db, GAME, 'flagged')!;
  expect(round.reReview).toBe(false);
  const rework = vi.fn(async (ticket: string, reason: string) => {
    void ticket;
    void reason;
  });
  await dispatchRework(deps.db, round, { rework, findMarker: async () => null }, () => '2026-01-03');
  expect(rework.mock.calls[0]?.[1]).toContain('Re-review: unchecked');
  expect(rework.mock.calls[0]?.[1]).toContain('Review round: flagged');
  expect(
    answerRound(deps.db, GAME, 'flagged', {
      verdict: 'needs_work',
      notes: 'Make it blue',
      reReview: true,
      source: 'command',
      at: '2026-01-02',
    }),
  ).toBe(false);
});

it('tells the worker to post a new round when re-review is checked', async () => {
  const deps = makeDeps();
  seedDesignGame(deps);
  postRound(deps.db, {
    id: 'checked',
    gameId: GAME,
    track: 'art',
    phase: 'concept',
    category: 'art',
    round: 1,
    ticket: '42',
    sha: 'a'.repeat(40),
    media: '[]',
    postedAt: '2026-01-01',
  });
  answerRound(deps.db, GAME, 'checked', {
    verdict: 'needs_work',
    notes: 'blue',
    reReview: true,
    source: 'command',
    at: '2026-01-02',
  });
  const rework = vi.fn(async (ticket: string, reason: string) => {
    void ticket;
    void reason;
  });
  await dispatchRework(
    deps.db,
    getRound(deps.db, GAME, 'checked')!,
    { rework, findMarker: async () => null },
    () => '2026-01-03',
  );
  expect(rework.mock.calls[0]?.[1]).toContain(
    'Re-review: required. Implement the changes and post a new review round.',
  );
});

it('preserves an unchecked choice when an approval note becomes needs-work', () => {
  const deps = makeDeps();
  seedDesignGame(deps);
  postRound(deps.db, {
    id: 'approval-note',
    gameId: GAME,
    track: 'art',
    phase: 'build',
    category: 'art',
    round: 1,
    ticket: '42',
    sha: 'a'.repeat(40),
    media: '[]',
    postedAt: '2026-01-01',
  });
  const answer = {
    verdict: 'approved' as const,
    notes: 'Make it blue',
    reReview: false,
    source: 'command' as const,
    at: '2026-01-02',
  };
  expect(answerRound(deps.db, GAME, 'approval-note', answer)).toBe(true);
  expect(getRound(deps.db, GAME, 'approval-note')).toMatchObject({ verdict: 'needs_work', reReview: false });
  expect(answerRound(deps.db, GAME, 'approval-note', answer)).toBe(true);
  expect(answerRound(deps.db, GAME, 'approval-note', { ...answer, reReview: true })).toBe(false);
});
