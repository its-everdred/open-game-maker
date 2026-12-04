import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement } from 'react';
import { Link } from 'react-router';

import type { CreatorCommand, QuestionSession } from '@ogm/contracts/browser';

import { Icon } from '../../components/Icon';
import { GlassMenuItem, GlassOrb, GlassSheet } from '../../components/glass';
import { openConversation } from '../build-chat/conversation';
import { useEnergy } from '../energy/api';
import type { WorkerBuild } from '../worker-builds/BuildTracker';
import type { ReviewCommand, ReviewTarget } from '../worker-builds/review-command';
import { ReviewInbox } from '../worker-builds/ReviewInbox';
import { TicketDetail } from '../worker-builds/TicketDetail';
import type { WorkerReview } from '../worker-builds/useWorkerReviews';
import { decisionSub, type ReviewCard, type WorkRow, type WorkState } from './model';
import './game-menu.css';

const STATE_LABEL: Record<WorkState, string> = { wait: 'Waiting on you', work: 'Working', done: 'Done' };

export type EditMenuAction = {
  id: string;
  label: string;
  icon: string;
  disabled?: boolean;
  checked?: boolean;
  onSelect(): void;
};

type EditMenuProps = {
  open: boolean;
  onClose(): void;
  cards: readonly ReviewCard[];
  reviewsEntry?: ReactElement;
  sessions: readonly QuestionSession[];
  /** This game's open decisions that are not review requests; each opens the decision deck. */
  decisions: readonly CreatorCommand[];
  rows: readonly WorkRow[];
  /** What the review inbox needs beyond the opened card. */
  inbox: {
    workers: WorkerBuild[];
    reviews: readonly WorkerReview[];
    commands: readonly ReviewCommand[];
    readOnlyReviewGames?: readonly string[];
    targets: readonly ReviewTarget[];
    error: boolean;
    incomplete: boolean;
  };
  creatorId?: string;
  gamePath?: string;
  title?: string;
  onBug?(): void;
  onActivity?(): void;
  showUtilities?: boolean;
  utility?: ReactElement;
  sheet?: ReactElement | null;
  admin: boolean;
  canCreate?: boolean;
  signedIn: boolean;
  signingOut: boolean;
  actions: readonly EditMenuAction[];
  extras: readonly ReactElement[];
  onQuestions(session: QuestionSession): void;
  onDecision(command: CreatorCommand): void;
  /** Opens the owner's thread with the Executor; absent when the creator has none. */
  onAsk?: () => void;
  onSignOut(): void;
};

/**
 * The editor's game menu (#1326, Claude Design "Editor + Play Menus"): a paused modal with the reviews ready for the
 * creator first, the game's work and its agents next, Energy, then a quiet More. It stays mounted while closed so the
 * editor's tools and a game extra's pending work keep their place.
 */
export function EditMenu({
  open,
  onClose,
  cards,
  reviewsEntry,
  sessions,
  decisions,
  rows,
  inbox,
  creatorId,
  gamePath,
  title = 'Menu',
  onBug,
  onActivity,
  showUtilities = false,
  utility,
  sheet,
  admin,
  canCreate = true,
  signedIn,
  signingOut,
  actions,
  extras,
  onQuestions,
  onDecision,
  onAsk,
  onSignOut,
}: EditMenuProps) {
  const resume = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [review, setReview] = useState<ReviewCard>();
  const [detail, setDetail] = useState<WorkRow>();
  const reviewCount = cards.length + decisions.length + sessions.length;
  const ask = actions.find((action) => action.id === 'ask-change');
  const play = actions.find((action) => action.id === 'play');
  const games = actions.find((action) => action.id === 'games');

  useEffect(() => {
    if (open) {
      resume.current?.querySelector('button')?.focus();
      return;
    }
    // Whatever closes the menu (a room's resume included) takes its review and ticket layers with it.
    setMore(false);
    setReview(undefined);
    setDetail(undefined);
  }, [open]);

  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const elements = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => !element.closest('[hidden]') && element.getClientRects().length > 0);
    if (!elements.length) return;
    const first = elements[0]!;
    const last = elements[elements.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="ogm-glass-scrim game-menu-shade"
      data-gm-overlay-allowed
      hidden={!open}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <GlassSheet
        id="studio-menu-panel"
        className="game-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        onKeyDown={trapFocus}
      >
        <div className="game-menu-head">
          <h2>{title}</h2>
          <div ref={resume}>
            <GlassOrb aria-label="Close menu" onClick={onClose}>
              <Icon name="close" />
            </GlassOrb>
          </div>
        </div>
        <div className="game-menu-quick">
          {play ? (
            <GlassOrb
              size="lg"
              tone="go"
              aria-label={play.label}
              disabled={play.disabled}
              onClick={() => {
                onClose();
                play.onSelect();
              }}
            >
              <Icon name="play" className="is-solid" />
            </GlassOrb>
          ) : null}
          {ask ? (
            <GlassOrb
              size="lg"
              aria-label={ask.label}
              disabled={ask.disabled}
              onClick={() => {
                onClose();
                ask.onSelect();
              }}
            >
              <Icon name="chat" />
            </GlassOrb>
          ) : null}
          {gamePath && canCreate ? (
            <Link
              className="ogm-glass-orb ogm-tone-glass ogm-size-lg"
              to={`${gamePath}/releases?action=publish`}
              onClick={onClose}
              aria-label="Publish"
            >
              <Icon name="publish" />
            </Link>
          ) : null}
          {onBug ? (
            <GlassOrb size="lg" aria-label="Report a problem" onClick={onBug}>
              <Icon name="bug" />
            </GlassOrb>
          ) : null}
        </div>
        <div className="game-menu-body is-edit">
          {sheet ? <div className="game-menu-detail">{sheet}</div> : null}
          {reviewsEntry ??
            (reviewCount > 0 ? (
              <section className="game-menu-sec" style={{ gridArea: 'a' }} aria-label="Review">
                <h3 className="game-menu-sh">
                  Needs you<span className="game-menu-cnt">{reviewCount}</span>
                </h3>
                {cards.map((card) => (
                  <button key={card.key} type="button" className="game-menu-rev" onClick={() => setReview(card)}>
                    {card.image ? <img src={card.image} alt="" /> : <span className="game-menu-rev-blank" />}
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">{card.title}</span>
                      <span className="game-menu-rev-sub">{card.sub}</span>
                    </span>
                    <span className="game-menu-rev-go ogm-glass-button ogm-tone-warn ogm-size-sm">Review</span>
                  </button>
                ))}
                {decisions.map((command) => (
                  <button
                    key={`decision:${command.decision_id}`}
                    type="button"
                    className="game-menu-rev"
                    onClick={() => onDecision(command)}
                  >
                    <span className="game-menu-rev-blank">
                      <Icon name="chat" />
                    </span>
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">{command.summary || command.title}</span>
                      <span className="game-menu-rev-sub">{decisionSub(command)}</span>
                    </span>
                    <span className="game-menu-rev-go ogm-glass-button ogm-tone-warn ogm-size-sm">Review</span>
                  </button>
                ))}
                {sessions.map((session) => (
                  <button
                    key={`questions:${session.game_id}`}
                    type="button"
                    className="game-menu-rev"
                    aria-label={`Quick voice chat, ${session.count} questions`}
                    onClick={() => onQuestions(session)}
                  >
                    <span className="game-menu-rev-blank">
                      <Icon name="mic" />
                    </span>
                    <span className="game-menu-rev-text">
                      <span className="game-menu-rev-title">Quick voice chat</span>
                      <span className="game-menu-rev-sub">{session.count}</span>
                    </span>
                    <span className="game-menu-rev-go ogm-glass-button ogm-tone-warn ogm-size-sm">
                      <Icon name="mic" />
                    </span>
                  </button>
                ))}
              </section>
            ) : null)}
          {rows.length > 0 ? (
            <section className="game-menu-sec" style={{ gridArea: 'b' }} aria-label="Work">
              <h3 className="game-menu-sh">
                Work<span className="game-menu-cnt">{rows.length}</span>
                {onActivity ? (
                  <button className="game-menu-all" type="button" onClick={onActivity}>
                    All
                  </button>
                ) : null}
              </h3>
              {rows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  className="game-menu-row"
                  data-state={row.state}
                  onClick={() => (row.jobId ? openConversation(row.jobId) : setDetail(row))}
                >
                  <span className="game-menu-row-top">
                    <span className="game-menu-row-title">{row.title}</span>
                    {row.percent !== null ? <span className="game-menu-row-pct">{row.percent}%</span> : null}
                  </span>
                  <span
                    className="game-menu-bar"
                    role="progressbar"
                    aria-label={`${row.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={row.percent ?? undefined}
                  >
                    <span
                      data-unknown={row.percent === null || undefined}
                      style={{ width: `${row.percent ?? 30}%` } as CSSProperties}
                    />
                  </span>
                  <span className="game-menu-row-meta">
                    <span className="game-menu-pill">{STATE_LABEL[row.state]}</span>
                    {row.last ? <span className="game-menu-row-last">{row.last}</span> : null}
                  </span>
                </button>
              ))}
            </section>
          ) : null}
          <section className="game-menu-sec" style={{ gridArea: 'd' }}>
            <div className="game-menu-places">
              {onActivity ? (
                <GlassMenuItem aria-label="Activity" className="game-menu-activity" onClick={onActivity}>
                  <Icon name="activity" />
                  Activity
                </GlassMenuItem>
              ) : null}
              {gamePath && canCreate ? (
                <Link
                  aria-label="Versions"
                  className="ogm-glass-row game-menu-place"
                  to={`${gamePath}/versions`}
                  onClick={onClose}
                >
                  <Icon name="versions" />
                  Versions
                </Link>
              ) : null}
              <Link aria-label="Settings" className="ogm-glass-row game-menu-place" to="/settings" onClick={onClose}>
                <Icon name="settings" />
                Settings
              </Link>
              {admin ? (
                <Link aria-label="Admin" className="ogm-glass-row game-menu-place" to="/admin" onClick={onClose}>
                  <Icon name="admin" />
                  Admin
                </Link>
              ) : null}
              {games ? (
                <GlassMenuItem
                  aria-label="Games"
                  disabled={games.disabled}
                  onClick={() => {
                    onClose();
                    games.onSelect();
                  }}
                >
                  <Icon name="games" />
                  Games
                </GlassMenuItem>
              ) : (
                <Link aria-label="Games" className="ogm-glass-row game-menu-place" to="/all" onClick={onClose}>
                  <Icon name="games" />
                  Games
                </Link>
              )}
              {signedIn && open ? <EnergySection onClose={onClose} /> : null}
            </div>
            {showUtilities ? (
              <button
                type="button"
                className="game-menu-more"
                aria-expanded={more}
                aria-controls="game-menu-more"
                onClick={() => setMore(!more)}
              >
                <Icon name="more" />
                <span>More</span>
                <Icon name="caretRight" className="game-menu-chev" />
              </button>
            ) : null}
            <div id="game-menu-more" className="game-menu-mlist" hidden={!showUtilities || !more}>
              {actions
                .filter((action) => action.id !== 'play' && action.id !== 'games' && action.id !== 'ask-change')
                .map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    className="game-menu-mi"
                    disabled={action.disabled}
                    role={action.checked === undefined ? undefined : 'switch'}
                    aria-checked={action.checked}
                    onClick={() => {
                      if (action.checked === undefined) onClose();
                      action.onSelect();
                    }}
                  >
                    <Icon name={action.icon} />
                    {action.label}
                    {action.checked !== undefined && <span className="game-menu-switch" aria-hidden="true" />}
                  </button>
                ))}
              {onAsk ? (
                <button
                  type="button"
                  className="game-menu-mi"
                  onClick={() => {
                    onClose();
                    onAsk();
                  }}
                >
                  <Icon name="speak" />
                  Ask
                </button>
              ) : null}
              {gamePath && canCreate ? (
                <Link className="game-menu-mi" to={`/all/activity?game=${gamePath.slice(3)}`} onClick={onClose}>
                  <Icon name="activity" />
                  All activity
                </Link>
              ) : null}
              {gamePath && canCreate ? (
                <>
                  <Link className="game-menu-mi" to={`${gamePath}/releases?action=rollback`} onClick={onClose}>
                    <Icon name="rollback" />
                    Rollback
                  </Link>
                </>
              ) : null}
              {signedIn ? (
                <Link className="game-menu-mi" to="/settings/credits" onClick={onClose}>
                  <Icon name="credits" />
                  Credits
                </Link>
              ) : null}
              {signedIn ? (
                <button type="button" className="game-menu-mi is-out" disabled={signingOut} onClick={onSignOut}>
                  <Icon name="signOut" />
                  Sign out
                </button>
              ) : null}
              {extras.length > 0 ? <div className="game-menu-extras">{extras}</div> : null}
              {utility}
            </div>
            {/* The editor's tools render here (EditorChrome looks the slot up when it mounts). */}
            <div id="studio-editor-tools" className="studio-editor-tools" hidden={!more} />
          </section>
        </div>
      </GlassSheet>
      {review ? (
        <ReviewInbox
          creatorId={creatorId}
          workers={inbox.workers}
          reviews={inbox.reviews}
          commands={inbox.commands}
          readOnlyReviewGames={inbox.readOnlyReviewGames}
          initialReview={'review' in review ? review.review : undefined}
          initialCommand={'command' in review ? review.command : undefined}
          initialTarget={'target' in review ? review.target : undefined}
          targets={'target' in review ? [review.target] : []}
          error={inbox.error}
          incomplete={inbox.incomplete}
          onClose={() => setReview(undefined)}
        />
      ) : null}
      {detail?.ticket ? (
        <TicketDetail
          gameId={detail.gameId}
          ticket={detail.ticket}
          title={detail.title}
          creatorId={creatorId}
          onClose={() => setDetail(undefined)}
        />
      ) : null}
    </div>
  );
}

// Resource readings use the same data as the resource screen.
function EnergySection({ onClose }: { onClose(): void }) {
  const energy = useEnergy();
  const sources = energy.data?.sources ?? [];
  const remaining = (match: (id: string) => boolean) => {
    const values = sources
      .filter((source) => match(source.id) && !source.stale && source.usedPercent !== null)
      .map((source) => source.usedPercent as number);
    return values.length ? `${Math.round(Math.max(0, Math.min(100, 100 - Math.max(...values))))}%` : '–';
  };
  const minerals = remaining((id) => /^(claude|codex):/.test(id));
  const gas = remaining((id) => id === 'fal');
  return (
    <Link
      to="/settings/energy"
      className="ogm-glass-row game-menu-place"
      aria-label={`Minerals ${minerals}, Gas ${gas}`}
      onClick={onClose}
    >
      <img src="/resources/minerals.svg" alt="" width="20" height="20" />
      <span>{minerals}</span>
      <img src="/resources/gas.svg" alt="" width="20" height="20" />
      <span>{gas}</span>
    </Link>
  );
}
