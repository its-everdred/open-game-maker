import type { Card } from './cards.ts';

const roundOf = (card: Card) => `${card.repo}#${card.source ?? ''}#${card.ticket}`;
const time = (card: Card) => Date.parse(card.at) || 0;
// A gameplay card with no play link is blocked later; it must not hide a playable card of its round.
const blocked = (card: Card) => !!card.requiresPlay && !card.play;
// Commands are answered through the relay, then live feed rounds, then the ticket's own card.
const rank = (card: Card) => (card.decision ? 2 : card.key.startsWith('pack-') ? 1 : 0);

/**
 * One card per ticket round (#2153): a ticket's Commands, live rounds and review ticket card are the same round. The
 * newest Command (else feed round, else ticket card) is the card; older ones are superseded, and the ticket card's
 * evidence is added to a review card instead of showing twice.
 */
export function oneCardPerRound(cards: Card[]): Card[] {
  const winners = new Map<string, Card>();
  for (const card of cards) {
    if (!card.ticket || blocked(card)) continue;
    const best = winners.get(roundOf(card));
    if (!best || rank(card) > rank(best) || (rank(card) === rank(best) && time(card) > time(best)))
      winners.set(roundOf(card), card);
  }
  return cards.flatMap((card) => {
    const winner = card.ticket && !blocked(card) ? winners.get(roundOf(card)) : undefined;
    if (!winner || winner === card) return [card];
    if (rank(card) === 0) {
      // Only review cards show shared media; choice cards carry their media on the options.
      const shared = new Set(winner.shared.map((item) => item.src));
      if (winner.mode === 'review') winner.shared.push(...card.shared.filter((item) => !shared.has(item.src)));
      if (card.play) winner.play ??= card.play;
      if (card.link) winner.link ??= card.link;
    }
    return [];
  });
}

/** Rounds that still show more than one open card; the page must show none (#2153). */
export function duplicateRounds(cards: Card[]): Record<string, string[]> {
  const keys: Record<string, string[]> = {};
  for (const card of cards) if (card.ticket) (keys[roundOf(card)] ??= []).push(card.key);
  return Object.fromEntries(Object.entries(keys).filter(([, list]) => list.length > 1));
}
