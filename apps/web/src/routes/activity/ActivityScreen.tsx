import { useState } from 'react';
import { useQueries, useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { api } from '../../lib/api/client';
import { pollWithAccess } from '../../lib/api/poll-access';
import { blobUrl } from '../../lib/blob-url';
import type { Job } from '@ogm/contracts';
import type { TicketDetailView } from '../../features/worker-builds/TicketDetail';
import type { Round } from '../review/RoundReviews';
import { Link, useSearchParams } from 'react-router';
import { Icon } from '../../components/Icon';
import { GlassButton, GlassOrb, GlassSegmented, GlassStatus } from '../../components/glass';
import { isTerminal } from '../../features/build-chat/jobs';
import { openConversation } from '../../features/build-chat/conversation';
import { TicketConversation, type ConversationTarget } from '../../features/worker-builds/TicketConversation';
import { usePastTickets } from '../../features/worker-builds/usePastTickets';
import { useWorkers } from '../../features/worker-builds/useWorkers';
import { RoundMedia } from '../review/RoundMedia';
import { SettingsPage } from '../settings/SettingsPage';
import { countLine, jobBucket, useActivityGames, workerBucket, type Bucket } from './useActivityGames';
import './activity.css';

export function ActivityScreen() {
  const { session, creatorId, admin, allGames, jobs, games } = useActivityGames();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const requestedGame = params.get('game');
  const [scope, setScope] = useState(requestedGame ?? 'all');
  const scopeReady = !jobs.isLoading && !(admin && allGames.isLoading);
  const effectiveScope = scope !== 'all' && scopeReady && !games.some((game) => game.id === scope) ? 'all' : scope;
  const scopedGames = effectiveScope === 'all' ? games : games.filter((game) => game.id === effectiveScope);
  const workers = useWorkers(scopedGames, undefined, creatorId, true);
  const past = usePastTickets(scopedGames, creatorId);
  const [artifactPages, setArtifactPages] = useState(1);
  const roundRequests = scopedGames.flatMap((game) =>
    Array.from({ length: artifactPages }, (_, page) => ({ gameId: game.id, page })),
  );
  const artifacts = useQueries({
    queries: roundRequests.map(({ gameId, page }) => ({
      queryKey: ['activity-artifacts', creatorId, gameId, page],
      enabled: Boolean(creatorId),
      queryFn: () =>
        api<{ rounds: Round[] }>(
          `/games/${encodeURIComponent(gameId)}/review-rounds?includeGameplay=1&activity=1&activityOffset=${page * 20}`,
        ),
      retry: false,
      refetchInterval: workers.activity.length > 0 ? 60_000 : 300_000,
    })),
  });
  const adminJobs = useQuery({
    queryKey: ['activity-jobs', creatorId, scopedGames.map((game) => game.id)],
    enabled: Boolean(creatorId && allGames.data),
    queryFn: async () => ({
      jobs: (
        await Promise.all(
          scopedGames.map((game) => {
            const path = `/jobs?gameId=${encodeURIComponent(game.id)}`;
            return pollWithAccess(session?.session?.id, path, () => api<{ jobs: Job[] }>(path));
          }),
        )
      ).flatMap((page) => page.jobs),
    }),
    refetchInterval: 15_000,
    retry: false,
  });
  const [conversation, setConversation] = useState<{
    owner: string;
    target: Extract<ConversationTarget, { gameId: string }>;
  }>();
  const scopedJobs = creatorId
    ? (allGames.data ? (adminJobs.isError ? [] : (adminJobs.data?.jobs ?? [])) : jobs.jobs).filter((job) =>
        scopedGames.some((game) => game.id === job.gameId),
      )
    : [];
  const jobRows = scopedJobs.filter((job) => !isTerminal(job.state));
  const closedJobs = scopedJobs.filter((job) => isTerminal(job.state));
  const tickets = [
    ...workers.activity.map(({ gameId, worker }) => ({ gameId, ticket: worker.ticket })),
    ...past.tickets.map(({ gameId, ticket }) => ({ gameId, ticket })),
  ];
  const visibleTickets = tickets.slice(0, artifactPages * 3);
  const detailQueries = useQueries({
    queries: visibleTickets.map(({ gameId, ticket }) => ({
      queryKey: ['activity-ticket-detail', creatorId, gameId, ticket],
      enabled: Boolean(creatorId),
      queryFn: () =>
        api<TicketDetailView>(
          `/games/${encodeURIComponent(gameId)}/tickets/${encodeURIComponent(ticket)}/detail?activity=1`,
        ),
      refetchInterval: (query: Query<TicketDetailView>) =>
        query.state.status === 'error' || query.state.data?.running || query.state.data?.mediaPending
          ? 15_000
          : 300_000,
      retry: false,
    })),
  });
  const live = [
    ...workers.activity.map(({ gameId, worker }) => ({
      gameId,
      key: `${gameId}:${worker.ticket}`,
      title: worker.title,
      bucket: workerBucket(worker),
      status: workerStatus(worker.state),
      open: () =>
        setConversation({ owner: creatorId!, target: { gameId, ticket: worker.ticket, title: worker.title } }),
    })),
    ...jobRows.map((job) => ({
      gameId: job.gameId,
      key: job.id,
      title: job.plan.title,
      bucket: jobBucket(job),
      status: jobStatus(job),
      open: () => openConversation(job.id),
    })),
  ].sort((a, b) => BUCKET_ORDER.indexOf(a.bucket) - BUCKET_ORDER.indexOf(b.bucket));
  const artifactsFor = (gameId: string) => [
    ...detailQueries.flatMap((query, index) =>
      visibleTickets[index]!.gameId !== gameId || query.isError
        ? []
        : (query.data?.media ?? [])
            .filter((item) => item.kind !== 'audio')
            .map((item) => (
              <figure key={`${visibleTickets[index]!.ticket}:${item.id}`}>
                {item.kind === 'image' ? (
                  <img src={blobUrl(item.blobId)} alt={item.caption ?? 'Ticket artifact'} loading="lazy" />
                ) : (
                  <video src={blobUrl(item.blobId)} controls playsInline preload="metadata" />
                )}
                <figcaption>{item.caption ?? `#${visibleTickets[index]!.ticket}`}</figcaption>
              </figure>
            )),
    ),
    ...artifacts.flatMap((query, requestIndex) =>
      roundRequests[requestIndex]!.gameId !== gameId || query.isError
        ? []
        : (query.data?.rounds ?? []).flatMap((round) =>
            round.media
              .filter((item) => item.kind !== 'audio' && item.role !== 'target')
              .map((item, index) => (
                <figure key={`${round.id}:${index}`}>
                  <RoundMedia media={[item]} />
                  <figcaption>#{round.ticket}</figcaption>
                </figure>
              )),
          ),
    ),
  ];
  const loading = jobs.isLoading || workers.loading || past.loading || (admin && allGames.isLoading);
  const failedGames = scopedGames.filter((game) => workers.failed?.includes(game.id));
  const otherError =
    past.error ||
    artifacts.some((query) => query.isError) ||
    detailQueries.some((query) => query.isError) ||
    adminJobs.isError ||
    jobs.isError ||
    allGames.isError;
  const retry = () => void queryClient.refetchQueries({ type: 'active' });
  const closedCount = past.tickets.length + closedJobs.length;
  const moreArtifacts =
    visibleTickets.length < tickets.length ||
    artifacts.some(
      (query, index) => roundRequests[index]?.page === artifactPages - 1 && (query.data?.rounds.length ?? 0) === 20,
    );
  return (
    <SettingsPage title="Activity" back="/settings">
      {creatorId && (
        <div className="activity-content">
          {requestedGame && games.some((game) => game.id === requestedGame) && (
            <GlassSegmented
              label="Scope"
              value={effectiveScope}
              onValueChange={setScope}
              options={[
                { value: requestedGame, label: games.find((game) => game.id === requestedGame)?.title ?? 'This game' },
                { value: 'all', label: 'All my games' },
              ]}
            />
          )}
          {loading && <p role="status">Loading activity…</p>}
          {failedGames.map((game) => (
            <ActivityError key={game.id} text={`${game.title} didn’t load`} onRetry={retry} />
          ))}
          {otherError && <ActivityError text="Some activity is unavailable" onRetry={retry} />}
          {/* An error already explains an empty page; only a clean, empty answer means nothing is running. */}
          {!loading && !otherError && failedGames.length === 0 && live.length === 0 && (
            <p className="activity-card activity-idle">
              <Icon name="check" /> Nothing running
            </p>
          )}
          {scopedGames.map((game) => {
            const rows = live.filter((row) => row.gameId === game.id);
            if (rows.length === 0) return null;
            const cover = jobs.games.find((entry) => entry.id === game.id)?.coverUrl;
            const media = artifactsFor(game.id);
            return (
              <section className="activity-card" key={game.id} aria-label={game.title}>
                <header>
                  {cover && <img src={cover} alt="" />}
                  <span>
                    <h2>{game.title}</h2>
                    <small>{countLine(rows.map((row) => row.bucket))}</small>
                  </span>
                </header>
                <div className="activity-rows">
                  {rows.map((row) => (
                    <button type="button" className="activity-row" key={row.key} onClick={row.open}>
                      <span>{row.title}</span>
                      <GlassStatus tone={row.bucket === 'next' ? 'wait' : row.bucket}>{row.status}</GlassStatus>
                    </button>
                  ))}
                </div>
                {media.length > 0 && (
                  <div className="activity-artifacts" data-parity-live="true">
                    {media}
                  </div>
                )}
              </section>
            );
          })}
          {live.length > 0 && moreArtifacts && (
            <GlassButton onClick={() => setArtifactPages((pages) => pages + 1)}>More artifacts</GlassButton>
          )}
          {closedCount > 0 && (
            <details className="activity-card">
              <summary>Completed · {closedCount}</summary>
              <div className="activity-rows">
                {closedJobs.map((job) => (
                  <button type="button" className="activity-row" key={job.id} onClick={() => openConversation(job.id)}>
                    <span>{job.plan.title}</span>
                    <GlassStatus tone={job.state === 'done' ? 'done' : 'wait'}>
                      {job.state === 'done' ? 'Done' : job.state === 'cancelled' ? 'Cancelled' : 'Failed'}
                    </GlassStatus>
                  </button>
                ))}
                {past.tickets.map((ticket) => (
                  <div className="activity-closed-row" key={`${ticket.gameId}:${ticket.ticket}`}>
                    <button
                      type="button"
                      className="activity-row"
                      onClick={() =>
                        setConversation({
                          owner: creatorId,
                          target: { gameId: ticket.gameId, ticket: ticket.ticket, title: ticket.title },
                        })
                      }
                    >
                      <span>{ticket.title}</span>
                      <GlassStatus tone={ticket.outcome === 'Completed' ? 'done' : 'wait'}>
                        {ticket.outcome === 'Completed' ? 'Done' : ticket.outcome}
                      </GlassStatus>
                    </button>
                    {ticket.outcome === 'Completed' &&
                      jobs.games.some((game) => game.id === ticket.gameId && game.live) && (
                        <Link
                          className="ogm-glass-button ogm-tone-go ogm-size-sm"
                          to={`/g/${encodeURIComponent(ticket.gameId)}`}
                          aria-label={`Play ${ticket.title}`}
                        >
                          Play
                        </Link>
                      )}
                  </div>
                ))}
              </div>
            </details>
          )}
          {conversation &&
            conversation.owner === creatorId &&
            scopedGames.some((game) => game.id === conversation.target.gameId) && (
              <TicketConversation
                key={`${conversation.target.gameId}:${conversation.target.ticket}`}
                ticket={conversation.target}
                creatorId={creatorId}
                onClose={() => setConversation(undefined)}
              />
            )}
        </div>
      )}
    </SettingsPage>
  );
}

const BUCKET_ORDER: Bucket[] = ['you', 'work', 'next'];

const workerStatus = (state: string | undefined) =>
  state === 'human-review'
    ? 'Needs you'
    : state === 'parked'
      ? 'Parked'
      : state === 'error'
        ? 'Stopped'
        : state === 'ci-wait'
          ? 'Waiting for checks'
          : state === 'todo'
            ? 'Queued'
            : 'Working';

const jobStatus = (job: Job) =>
  job.stage === 'paused' || job.stage === 'out_of_budget'
    ? 'Paused'
    : job.stage === 'parked'
      ? 'Parked'
      : jobBucket(job) === 'next'
        ? 'Queued'
        : 'Working';

function ActivityError({ text, onRetry }: { text: string; onRetry(): void }) {
  return (
    <div className="activity-card activity-error" role="alert">
      <Icon name="bug" />
      <span>{text}</span>
      <GlassOrb size="sm" aria-label="Retry" onClick={onRetry}>
        <Icon name="replay" />
      </GlassOrb>
    </div>
  );
}
