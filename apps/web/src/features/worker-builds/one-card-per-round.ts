import { commandSource, type ReviewCommand } from './review-command';
import type { WorkerReview } from './useWorkerReviews';

// One card per ticket round (#2153): the rounds list, previews and worker Commands can each carry the same round, and
// the creator must never see or answer it twice. A newer round supersedes the older one, a Command of a shown round is
// answered through that round's card, and otherwise a ticket's newest post is its one card.
export function oneCardPerRound(
  reviews: readonly WorkerReview[],
  commands: readonly ReviewCommand[],
): { reviews: WorkerReview[]; commands: ReviewCommand[] } {
  const open = reviews.filter((review) => review.kind === 'standalone-preview' || !review.round.superseded);
  const ticketOf = (review: WorkerReview) =>
    review.kind === 'standalone-preview' ? review.preview.ticket : review.round.ticket;
  const postedAt = (review: WorkerReview) =>
    Date.parse(review.kind === 'standalone-preview' ? review.preview.createdAt : (review.round.postedAt ?? '')) || 0;
  const group = (source: string, ticket: string) => `${source}:${ticket}`;
  const openedAt = (command: ReviewCommand) => Date.parse(command.opened_at) || 0;
  // Text-only product questions queue for a voice session and player reports belong to no ticket round.
  const inRound = (command: ReviewCommand): command is ReviewCommand & { ticket: string } =>
    !!command.ticket && command.text_only !== true && !command.decision_id.startsWith('report:');
  const carried = (command: ReviewCommand & { ticket: string }) =>
    open.some(
      (review) =>
        review.kind !== 'standalone-preview' &&
        review.gameId === commandSource(command) &&
        review.round.ticket === command.ticket &&
        (command.review_round_id === review.round.id || review.round.decisionIds?.includes(command.decision_id)),
    );
  const standalone = commands.filter(inRound).filter((command) => !carried(command));
  const newest = new Map<string, number>();
  const bump = (key: string, at: number) => newest.set(key, Math.max(newest.get(key) ?? 0, at));
  for (const review of open) bump(group(review.gameId, ticketOf(review)), postedAt(review));
  for (const command of standalone) bump(group(commandSource(command), command.ticket), openedAt(command));
  // A Command as new as anything else on its ticket is the card; of several, the last listed, so a tie shows one.
  const winners = new Map<string, ReviewCommand>();
  for (const command of standalone) {
    const key = group(commandSource(command), command.ticket);
    if (openedAt(command) >= (newest.get(key) ?? 0)) winners.set(key, command);
  }
  const shownReviews = new Map<string, WorkerReview>();
  for (const review of open) {
    const key = group(review.gameId, ticketOf(review));
    if (!winners.has(key) && postedAt(review) >= (newest.get(key) ?? 0)) shownReviews.set(key, review);
  }
  const shown = new Set(shownReviews.values());
  return {
    reviews: open.filter((review) => shown.has(review)),
    commands: commands.filter((command) => {
      if (!inRound(command)) return true;
      return carried(command) ? false : winners.get(group(commandSource(command), command.ticket)) === command;
    }),
  };
}
