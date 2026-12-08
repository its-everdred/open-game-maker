import { expect, it } from 'vitest';
import type { Card } from './cards.js';
import { duplicateRounds, oneCardPerRound } from './rounds.js';

const card = (key: string, extra: Partial<Card> = {}): Card => ({
  key,
  repo: 'core',
  ticket: 12,
  decision: '',
  title: key,
  at: '2026-12-07T10:00:00Z',
  mode: 'review',
  shared: [],
  options: [],
  ...extra,
});

// Kevin saw and answered the same ticket round twice: a Command, a feed round and the ticket card each made a card.
it('shows one card for two Commands posted for the same ticket round', () => {
  const cards = oneCardPerRound([
    card('dec_a', { decision: 'dec_a', at: '2026-12-07T10:00:00Z' }),
    card('dec_b', { decision: 'dec_b', at: '2026-12-07T10:05:00Z' }),
  ]);
  expect(cards.map((item) => item.key)).toEqual(['dec_b']);
  expect(duplicateRounds(cards)).toEqual({});
});

it('lets a new round Command replace the previous round feed card and fold the ticket evidence in', () => {
  const ticket = card('ticket-core-12', {
    at: '2026-12-07T12:00:00Z',
    shared: [
      { kind: 'img', src: 'm/a.png' },
      { kind: 'img', src: 'm/pr.png' },
    ],
    play: 'https://example.test/play',
  });
  const cards = oneCardPerRound([
    card('pack-rounds-12-r1', { at: '2026-12-07T09:00:00Z', shared: [{ kind: 'img', src: 'm/old.png' }] }),
    card('dec_new', { decision: 'dec_new', at: '2026-12-07T11:00:00Z', shared: [{ kind: 'img', src: 'm/a.png' }] }),
    ticket,
  ]);
  expect(cards.map((item) => item.key)).toEqual(['dec_new']);
  expect(cards[0]!.shared.map((item) => item.src)).toEqual(['m/a.png', 'm/pr.png']);
  expect(cards[0]!.play).toBe('https://example.test/play');
});

it('keeps the playable ticket card when the round Command is blocked for want of a play link', () => {
  const cards = oneCardPerRound([
    card('dec_a', { decision: 'dec_a', requiresPlay: true }),
    card('ticket-core-12', { play: 'https://example.test/play' }),
  ]);
  expect(cards.map((item) => item.key)).toEqual(['dec_a', 'ticket-core-12']);
});

it('keeps other tickets, other repositories and cards outside any ticket', () => {
  const cards = oneCardPerRound([
    card('dec_a', { decision: 'dec_a' }),
    card('dec_b', { decision: 'dec_b', ticket: 13 }),
    card('dec_c', { decision: 'dec_c', repo: 'open-games' }),
    card('pack-humble-x', { ticket: 0 }),
    card('pack-site-y', { ticket: 0 }),
  ]);
  expect(cards).toHaveLength(5);
});

it('reports a round that still has more than one card', () => {
  expect(
    duplicateRounds([card('dec_a'), card('pack-rounds-r1'), card('dec_b', { ticket: 13 }), card('x', { ticket: 0 })]),
  ).toEqual({ 'core##12': ['dec_a', 'pack-rounds-r1'] });
});
