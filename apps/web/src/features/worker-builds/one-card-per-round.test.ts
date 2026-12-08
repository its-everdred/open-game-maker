import { describe, expect, it } from 'vitest';

import { reviewCards } from '../game-menu/model';
import { oneCardPerRound } from './one-card-per-round';
import type { ReviewCommand } from './review-command';
import type { WorkerReview } from './useWorkerReviews';

function round(id: string, ticket: string, postedAt: string, extra: Record<string, unknown> = {}): WorkerReview {
  return {
    kind: 'round',
    gameId: 'g1',
    round: { id, ticket, postedAt, question: 'Which look?', media: [], superseded: false, ...extra },
  };
}

function command(decision_id: string, ticket: string | null, opened_at: string, extra = {}): ReviewCommand {
  return {
    job_id: null,
    ticket,
    title: 'Pick a look',
    command_id: decision_id,
    decision_id,
    version: 1,
    question: 'Which look?',
    options: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ],
    blocking: false,
    opened_at,
    game_id: 'g1',
    game_title: 'Blobs',
    ...extra,
  } as ReviewCommand;
}

// Kevin answered the same ticket round twice because a round and a worker Command each made a card (#2153).
describe('one in-app card per ticket round', () => {
  it('shows one card when a round and its Command both carry the round', () => {
    const { reviews, commands } = oneCardPerRound(
      [round('r1', '12', '2026-12-07T10:00:00Z')],
      [command('dec_a', '12', '2026-12-07T10:00:01Z', { review_round_id: 'r1' })],
    );
    expect(reviews.map((item) => item.kind === 'round' && item.round.id)).toEqual(['r1']);
    expect(commands).toEqual([]);
  });

  it('folds a Command the round names in its decision ids into the round card', () => {
    const { reviews, commands } = oneCardPerRound(
      [round('r1', '12', '2026-12-07T10:00:00Z', { decisionIds: ['dec_a'] })],
      [command('dec_a', '12', '2026-12-07T10:05:00Z')],
    );
    expect(reviewCards(reviews, commands, [])).toHaveLength(1);
  });

  it('shows one card for two posts of the same ticket round', () => {
    const cards = oneCardPerRound(
      [],
      [command('dec_a', '12', '2026-12-07T10:00:00Z'), command('dec_b', '12', '2026-12-07T10:02:00Z')],
    );
    expect(cards.commands.map((item) => item.decision_id)).toEqual(['dec_b']);
  });

  it('lets a new round replace the previous round card', () => {
    const { reviews } = oneCardPerRound(
      [round('r2', '12', '2026-12-07T11:00:00Z'), round('r1', '12', '2026-12-07T10:00:00Z', { superseded: true })],
      [],
    );
    expect(reviews.map((item) => item.kind === 'round' && item.round.id)).toEqual(['r2']);
  });

  it('lets a new round replace a Command left open from the previous round', () => {
    const { reviews, commands } = oneCardPerRound(
      [round('r2', '12', '2026-12-07T11:00:00Z')],
      [command('dec_old', '12', '2026-12-07T10:00:00Z', { review_round_id: 'r1' })],
    );
    expect(reviews).toHaveLength(1);
    expect(commands).toEqual([]);
  });

  it('lets a newer Command replace an older round card of the same ticket', () => {
    const { reviews, commands } = oneCardPerRound(
      [round('r1', '12', '2026-12-07T10:00:00Z')],
      [command('dec_new', '12', '2026-12-07T11:00:00Z')],
    );
    expect(reviews).toEqual([]);
    expect(commands.map((item) => item.decision_id)).toEqual(['dec_new']);
  });

  it('keeps other tickets, other games and Commands outside any round', () => {
    const other = { ...round('r9', '12', '2026-12-07T10:00:00Z'), gameId: 'g2' } as WorkerReview;
    const { reviews, commands } = oneCardPerRound(
      [round('r1', '12', '2026-12-07T10:00:00Z'), round('r3', '13', '2026-12-07T10:00:00Z'), other],
      [
        command('dec_free', null, '2026-12-07T11:00:00Z'),
        command('dec_text', '12', '2026-12-07T11:00:00Z', { text_only: true }),
        command('report:1', '12', '2026-12-07T11:00:00Z'),
      ],
    );
    expect(reviews).toHaveLength(3);
    expect(commands.map((item) => item.decision_id)).toEqual(['dec_free', 'dec_text', 'report:1']);
  });
});
