import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CreatorCommand, QuestionSession } from '@ogm/contracts/browser';
import { Icon } from '../../components/Icon';
import { GlowBackdrop } from '../commands-inbox/GlowBackdrop';
import { ReviewInbox } from '../worker-builds/ReviewInbox';
import type { WorkerBuild } from '../worker-builds/BuildTracker';
import { commandSource, targetSource, type ReviewCommand, type ReviewTarget } from '../worker-builds/review-command';
import type { WorkerReview } from '../worker-builds/useWorkerReviews';
import { decisionSub, reviewCards, type ReviewCard } from './model';
import './game-menu.css';

export function NeedsYou({
  workers,
  reviews,
  commands,
  targets,
  decisions,
  directCommands,
  sessions,
  readOnlyReviewGames,
  error,
  incomplete,
  onDecision,
  onQuestions,
  gameTitles,
  creatorId,
}: {
  workers: WorkerBuild[];
  reviews: readonly WorkerReview[];
  commands: readonly ReviewCommand[];
  targets: readonly ReviewTarget[];
  decisions: readonly CreatorCommand[];
  directCommands: readonly CreatorCommand[];
  sessions: readonly QuestionSession[];
  readOnlyReviewGames: readonly string[];
  error: boolean;
  incomplete: boolean;
  gameTitles: ReadonlyMap<string, string | undefined>;
  creatorId?: string;
  onDecision(command: CreatorCommand): void;
  onQuestions(session: QuestionSession): void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ReviewCard>();
  const [busy, setBusy] = useState(false);
  const entry = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const selectedOpener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) back.current?.focus();
  }, [open]);
  const cards = reviewCards(reviews, commands, targets, workers);
  const count = cards.length + decisions.length + sessions.length;
  const groups = new Map<string, { cards: ReviewCard[]; decisions: CreatorCommand[]; sessions: QuestionSession[] }>();
  const group = (id: string) => {
    const key = id === 'core:pc' ? 'core' : id;
    if (!groups.has(key)) groups.set(key, { cards: [], decisions: [], sessions: [] });
    return groups.get(key)!;
  };
  for (const card of cards)
    group(
      'review' in card
        ? card.review.gameId
        : 'command' in card
          ? commandSource(card.command)
          : targetSource(card.target),
    ).cards.push(card);
  for (const command of decisions) group(commandSource(command)).decisions.push(command);
  for (const session of sessions) group(session.game_id).sessions.push(session);
  return (
    <section className="game-menu-sec studio-needs-you" aria-label="Reviews">
      <button
        ref={entry}
        type="button"
        className="studio-reviews-entry"
        aria-label={`Reviews, ${count} open`}
        onClick={() => setOpen(true)}
      >
        <span className="studio-reviews-entry-icon">
          <Icon name="reviews" />
        </span>
        <strong>Reviews</strong>
        <span>{count}</span>
        <Icon name="caretRight" />
      </button>
      {open &&
        createPortal(
          <div
            ref={page}
            className="studio-reviews-page"
            role="dialog"
            aria-modal="true"
            aria-label="Reviews"
            data-studio-menu-boundary
            data-gm-overlay-allowed
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                if (busy) return;
                setSelected(undefined);
                setOpen(false);
                entry.current?.focus();
              } else if (event.key === 'Tab') {
                event.stopPropagation();
                const buttons = [
                  ...(page.current?.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
                  ) ?? []),
                ];
                if (event.shiftKey && document.activeElement === buttons[0]) {
                  event.preventDefault();
                  buttons.at(-1)?.focus();
                } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
                  event.preventDefault();
                  buttons[0]?.focus();
                }
              }
            }}
          >
            <GlowBackdrop />
            <header>
              <button
                ref={back}
                type="button"
                aria-label="Back to menu"
                disabled={busy}
                onClick={() => {
                  setSelected(undefined);
                  setOpen(false);
                  entry.current?.focus();
                }}
              >
                ‹
              </button>
              <h2>Reviews</h2>
              <span>{count}</span>
            </header>
            {error ? <p role="alert">Could not load all reviews.</p> : incomplete ? <p>Loading reviews…</p> : null}
            {[...groups].map(([id, items]) => (
              <section
                key={id}
                aria-label={
                  gameTitles.get(id) ||
                  items.sessions[0]?.game_title ||
                  items.decisions[0]?.game_title ||
                  (id === 'core' ? 'Open Game Maker' : id)
                }
              >
                <h3>
                  {gameTitles.get(id) ||
                    items.sessions[0]?.game_title ||
                    items.decisions[0]?.game_title ||
                    (id === 'core' ? 'Open Game Maker' : id)}{' '}
                  <span>{items.cards.length + items.decisions.length + items.sessions.length}</span>
                </h3>

                {items.cards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    className="game-menu-rev"
                    disabled={busy}
                    data-selected={selected?.key === card.key || undefined}
                    onClick={(event) => {
                      const reviewCommand = 'command' in card ? card.command : undefined;
                      const direct =
                        reviewCommand && !('source' in reviewCommand)
                          ? directCommands.find(
                              (command) =>
                                command.game_id === reviewCommand.game_id &&
                                command.decision_id === reviewCommand.decision_id,
                            )
                          : undefined;
                      const eligible =
                        direct ??
                        (reviewCommand &&
                        !('source' in reviewCommand) &&
                        reviewCommand.text_only &&
                        !readOnlyReviewGames.includes(reviewCommand.game_id)
                          ? reviewCommand
                          : undefined);
                      const hasMedia = eligible?.options.some(
                        (option) => option.media || option.playable || option.audio || option.audioClips?.length,
                      );
                      if (eligible && !hasMedia) onDecision(eligible);
                      else {
                        selectedOpener.current = event.currentTarget;
                        setSelected(card);
                      }
                    }}
                  >
                    {card.image ? <img src={card.image} alt="" /> : <span className="game-menu-rev-blank" />}
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">{card.title}</span>
                      <span className="game-menu-rev-sub">{card.sub}</span>
                    </span>
                    <span className="game-menu-rev-go">Review</span>
                  </button>
                ))}
                {items.decisions.map((command) => (
                  <button
                    key={`${'source' in command ? 'core' : command.game_id}:${command.decision_id}`}
                    type="button"
                    className="game-menu-rev"
                    disabled={busy}
                    onClick={() => onDecision(command)}
                  >
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">{command.summary || command.title}</span>
                      <span className="game-menu-rev-sub">{decisionSub(command)}</span>
                    </span>
                    <span className="game-menu-rev-go">Review</span>
                  </button>
                ))}
                {items.sessions.map((session) => (
                  <button
                    key={session.game_id}
                    type="button"
                    className="game-menu-rev"
                    disabled={busy}
                    onClick={() => onQuestions(session)}
                  >
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">Quick voice chat</span>
                      <span className="game-menu-rev-sub">{session.count} questions</span>
                    </span>
                    <span className="game-menu-rev-go">Review</span>
                  </button>
                ))}
              </section>
            ))}
            {selected && (
              <ReviewInbox
                embedded
                creatorId={creatorId}
                onBusyChange={setBusy}
                key={selected.key}
                workers={workers}
                reviews={reviews}
                commands={commands}
                targets={targets}
                readOnlyReviewGames={readOnlyReviewGames}
                error={error}
                incomplete={incomplete}
                initialReview={'review' in selected ? selected.review : undefined}
                initialCommand={'command' in selected ? selected.command : undefined}
                initialTarget={'target' in selected ? selected.target : undefined}
                onClose={() => {
                  setSelected(undefined);
                  (selectedOpener.current?.isConnected ? selectedOpener.current : back.current)?.focus();
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </section>
  );
}
