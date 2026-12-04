import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Job } from '@ogm/contracts';
import { api } from '../../lib/api/client';
import { commandSource, type ReviewCommand } from './review-command';
import { Dialog } from '../../components/Dialog';
import { openConversation } from '../build-chat/conversation';
import { TicketConversation } from './TicketConversation';
import { TicketDetail } from './TicketDetail';
import { BuildOrder } from './BuildOrder';
import { GlassOrb } from '../../components/glass';
import type { PastTicket } from './usePastTickets';
import type { ConversationTarget } from './TicketConversation';
import type { WorkerReview } from './useWorkerReviews';
import type { FinishedWorker } from './useWorkerFinishes';
import { pushToast, useNotify, type Update } from '../../lib/notify/slice';
import './build-tracker.css';

const EMPTY_UPDATES: readonly Update[] = [];

export type WorkerBuild = {
  ticket: string;
  title: string;
  percent: number | null;
  etaSeconds: number | null;
  startedAt?: string;
  elapsedSeconds?: number;
  state?: string;
  running?: boolean;
  phase?: string;
  /** One plain line on where the ticket stands (aiur's live activity or summary). */
  last?: string;
};

export function combinedPercent(workers: readonly WorkerBuild[]): number | null {
  return workers.length && workers.every((worker) => worker.percent !== null)
    ? Math.round(workers.reduce((sum, worker) => sum + worker.percent!, 0) / workers.length)
    : null;
}

type PanelProps = {
  workers: WorkerBuild[];
  past?: readonly PastTicket[];
  historyError?: boolean;
  historyLoading?: boolean;
  creatorId?: string;
  jobs?: readonly Job[];
  finished?: readonly FinishedWorker[];
};
export function BuildPanel({
  workers,
  past = [],
  historyError,
  historyLoading,
  creatorId,
  jobs = [],
  finished = [],
  id,
  gameId,
  onClose,
}: PanelProps & { id: string; gameId?: string; onClose?(): void }) {
  const allUpdates = useNotify((state) => (state.updateOwner === creatorId ? state.updates : EMPTY_UPDATES));
  const updates = gameId === undefined ? allUpdates : allUpdates.filter((update) => update.gameId === gameId);
  const [modal, setModal] = useState<'completed' | undefined>();
  const [expandedWorker, setExpandedWorker] = useState<string>();
  const [conversation, setConversation] = useState<ConversationTarget>();
  const [detail, setDetail] = useState<DetailTarget>();
  const [showBuildOrder, setShowBuildOrder] = useState(false);
  if (showBuildOrder && gameId)
    return (
      <BuildOrder
        key={`${gameId}:${creatorId}`}
        gameId={gameId}
        creatorId={creatorId}
        onBack={() => setShowBuildOrder(false)}
        onClose={onClose}
      />
    );
  return (
    <section className="worker-tracker-panel" id={id} aria-label="Activity">
      <div className="worker-tracker-heading">
        <h2>Activity</h2>
        {gameId && (
          <GlassOrb size="sm" aria-label="Build order" onClick={() => setShowBuildOrder(true)}>
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="6" height="5" rx="1.5" />
              <rect x="15" y="4" width="6" height="5" rx="1.5" />
              <rect x="9" y="15" width="6" height="5" rx="1.5" />
              <path d="M6 9v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9M12 13v2" />
            </svg>
          </GlassOrb>
        )}
        {onClose && (
          <button type="button" className="worker-tracker-close" aria-label="Close activity" onClick={onClose}>
            ×
          </button>
        )}
      </div>
      {finished.length > 0 && (
        <ul>
          {finished.map((item) => (
            <li key={item.ticket}>{item.title} is ready</li>
          ))}
        </ul>
      )}
      {updates.length > 0 && (
        <ul>
          {updates.map((update) => (
            <li key={update.id}>
              {update.text}
              {update.asset && (
                <div>
                  <p>{update.asset.text}</p>
                  <a href={update.asset.storeUrl} target="_blank" rel="noreferrer">
                    View update
                  </a>
                  <img
                    src={`/api/v1/asset-updates/${encodeURIComponent(update.asset.noticeId)}/screenshot`}
                    alt="Store page"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ul className="worker-tracker-list">
        {gameId && creatorId ? <ConversationActivity gameId={gameId} creatorId={creatorId} onClose={onClose} /> : null}
        {workers
          .filter((worker) => worker.state !== 'human-review')
          .map((worker) => (
            <li key={worker.ticket}>
              <WorkerRow
                worker={worker}
                expanded={expandedWorker === worker.ticket}
                onToggle={() => setExpandedWorker(expandedWorker === worker.ticket ? undefined : worker.ticket)}
              />
              {expandedWorker === worker.ticket && splitTicket(worker.ticket) && (
                <button
                  type="button"
                  onClick={() => setDetail({ ...splitTicket(worker.ticket)!, title: worker.title })}
                >
                  Details
                </button>
              )}
              {expandedWorker === worker.ticket && !splitTicket(worker.ticket) && (
                <small>{worker.percent == null ? 'Progress unavailable' : `${worker.percent}% complete`}</small>
              )}
              <ProgressBar
                worker={worker}
                label={waitingLabel(worker.state) ?? (worker.percent == null ? 'In progress' : `${worker.percent}%`)}
              />
              {expandedWorker === worker.ticket &&
                (worker.phase || worker.elapsedSeconds != null) &&
                !waitingLabel(worker.state) && (
                  <small>
                    {[
                      worker.phase,
                      worker.elapsedSeconds == null
                        ? undefined
                        : `${Math.floor(worker.elapsedSeconds / 60)}m ${worker.elapsedSeconds % 60}s elapsed`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
            </li>
          ))}
        <li>
          <button type="button" onClick={() => setModal('completed')}>
            Completed
          </button>
        </li>
      </ul>
      {modal === 'completed' && (
        <Dialog
          title="Completed"
          className="job-conversation-dialog"
          backdropClassName="job-conversation-backdrop"
          onClose={() => setModal(undefined)}
        >
          <button
            type="button"
            className="job-conversation-close"
            aria-label="Close"
            onClick={() => setModal(undefined)}
          >
            ×
          </button>
          {historyLoading && <p>Loading completed tickets…</p>}
          {historyError && <p role="alert">Could not load completed tickets.</p>}
          <ul className="worker-tracker-list">
            {past.map((ticket) => (
              <li key={`${ticket.gameId}:${ticket.ticket}`}>
                <button
                  type="button"
                  onClick={() => {
                    setModal(undefined);
                    setDetail(ticket);
                  }}
                >
                  {ticket.title} · {ticket.outcome}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {detail && (
        <TicketDetail
          gameId={detail.gameId}
          ticket={detail.ticket}
          title={detail.title}
          creatorId={creatorId}
          onClose={() => setDetail(undefined)}
          onConversation={() => {
            const talk = conversationOf(detail, jobs);
            setDetail(undefined);
            if (typeof talk === 'string') openConversation(talk);
            else setConversation(talk);
          }}
        />
      )}
      {conversation && (
        <TicketConversation creatorId={creatorId} ticket={conversation} onClose={() => setConversation(undefined)} />
      )}
    </section>
  );
}

function ConversationActivity({ gameId, creatorId, onClose }: { gameId: string; creatorId: string; onClose?(): void }) {
  const { data } = useQuery({
    queryKey: ['game-conversations', creatorId, gameId],
    queryFn: () =>
      api<{ conversations: Array<{ id: string; branchId: string; kind: string; phase?: string }> }>(
        `/games/${encodeURIComponent(gameId)}/conversations`,
      ),
    retry: false,
  });
  return (data?.conversations ?? []).map((item) => {
    const title = item.kind === 'repair' ? 'Bug report' : 'Editor chat';
    return (
      <li key={item.id}>
        <button
          type="button"
          className="worker-tracker-row"
          onClick={() => {
            void (async () => {
              if (item.phase && item.phase !== 'released')
                await api(`/games/${encodeURIComponent(gameId)}/conversations/${encodeURIComponent(item.id)}/resume`, {
                  method: 'POST',
                });
              onClose?.();
              openConversation(item.id, { gameId, branchId: item.branchId, title });
            })().catch(() => pushToast('The conversation could not be resumed. Try again.'));
          }}
        >
          <strong>{title}</strong>
        </button>
        <ProgressBar
          worker={{ ticket: item.id, title, percent: null, etaSeconds: null }}
          label="Progress unavailable"
        />
      </li>
    );
  });
}

type DetailTarget = { gameId: string; ticket: string; title: string } | PastTicket;

// A worker's ticket is `<gameId>:<ticket>`; one without its game has no detail to open.
function splitTicket(ticket: string): { gameId: string; ticket: string } | undefined {
  const separator = ticket.lastIndexOf(':');
  return separator < 0 ? undefined : { gameId: ticket.slice(0, separator), ticket: ticket.slice(separator + 1) };
}

function WorkerRow({ worker, expanded, onToggle }: { worker: WorkerBuild; expanded: boolean; onToggle(): void }) {
  return (
    <button type="button" className="worker-tracker-row" aria-expanded={expanded} onClick={onToggle}>
      <strong>{worker.title}</strong>
    </button>
  );
}

// A ticket's conversation from its detail: its job's build chat when a job filed it, else the ticket's own
// creator-visible discussion, running or closed.
function conversationOf(target: DetailTarget, jobs: readonly Job[]): string | ConversationTarget {
  const past = 'outcome' in target ? target : undefined;
  const job =
    (past?.jobId ? jobs.find((item) => item.id === past.jobId) : undefined) ??
    jobs.find((item) => item.gameId === target.gameId && String(item.aiurIssueNumber) === target.ticket);
  return job?.id ?? target;
}

export function missingReviewTargets(
  workers: readonly WorkerBuild[],
  reviews: readonly WorkerReview[],
  commands: readonly ReviewCommand[],
) {
  return workers.flatMap((worker) => {
    if (worker.state !== 'human-review') return [];
    const target = splitTicket(worker.ticket);
    if (!target) return [];
    const { gameId, ticket } = target;
    if (
      reviews.some(
        (review) =>
          review.gameId === gameId &&
          (review.kind === 'standalone-preview' ? review.preview.ticket : review.round.ticket) === ticket,
      ) ||
      commands.some((command) => commandSource(command) === gameId && command.ticket === ticket)
    )
      return [];
    return [{ gameId, ticket, title: worker.title }];
  });
}

function waitingLabel(state?: string): string | undefined {
  return (
    { 'human-review': 'Needs review', 'ci-wait': 'Waiting for checks', merging: 'Merging' } as Record<string, string>
  )[state ?? ''];
}

function ProgressBar({ worker, label }: { worker?: WorkerBuild; label: string }) {
  const percent = worker?.percent;
  return (
    <span
      className="worker-tracker-bar"
      role="progressbar"
      aria-label={`${worker?.title ?? label} progress`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
      aria-valuetext={percent == null ? 'Progress unavailable' : undefined}
    >
      <span
        className={percent == null ? 'worker-tracker-indeterminate' : undefined}
        style={{ width: `${percent ?? 30}%` }}
      />
      <span className="worker-tracker-bar-label">{label}</span>
    </span>
  );
}
