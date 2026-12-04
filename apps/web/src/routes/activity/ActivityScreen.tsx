import { useState } from 'react';
import { useQueries, useQuery, type Query } from '@tanstack/react-query';
import { api } from '../../lib/api/client';
import { pollWithAccess } from '../../lib/api/poll-access';
import { blobUrl } from '../../lib/blob-url';
import type { Job } from '@ogm/contracts';
import type { TicketDetailView } from '../../features/worker-builds/TicketDetail';
import type { Round } from '../review/RoundReviews';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Icon } from '../../components/Icon';
import {
  GlassActivityRow,
  GlassButton,
  GlassOrb,
  GlassPane,
  GlassProgress,
  GlassRow,
  GlassSegmented,
  GlassStatus,
} from '../../components/glass';
import { useMyJobs, isTerminal } from '../../features/build-chat/jobs';
import { openConversation } from '../../features/build-chat/conversation';
import { TicketConversation, type ConversationTarget } from '../../features/worker-builds/TicketConversation';
import { useAdminReviewGames } from '../../features/worker-builds/useAdminReviewGames';
import { usePastTickets } from '../../features/worker-builds/usePastTickets';
import { useWorkers } from '../../features/worker-builds/useWorkers';
import { useSession } from '../../lib/api/session';
import { useAdminMe } from '../admin/api';
import { RoundMedia } from '../review/RoundMedia';
import './activity.css';

export function ActivityScreen() {
  const { data: session } = useSession();
  const principal = useAdminMe(Boolean(session));
  const creatorId =
    principal.attested && principal.data?.capability === 'creator' && principal.data.platformRole !== 'qa'
      ? session?.user.id
      : undefined;
  const admin = principal.data?.platformRole === 'admin' || principal.data?.platformRole === 'maintainer';
  const allGames = useAdminReviewGames(creatorId, Boolean(creatorId && admin));
  const jobs = useMyJobs(Boolean(creatorId));
  const games = creatorId
    ? admin
      ? (allGames.data?.games ?? (jobs.isError ? [] : jobs.games.filter((game) => game.ownerId === creatorId)))
      : jobs.isError
        ? []
        : jobs.games.filter((game) => game.ownerId === creatorId)
    : [];
  const navigate = useNavigate();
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
  const queuedJob = (job: Job) =>
    ['queued', 'admitted', 'filed'].includes(job.state) ||
    job.stage === 'parked' ||
    job.stage === 'paused' ||
    job.stage === 'out_of_budget';
  const jobsForSection = (title: string) => jobRows.filter((job) => title === (queuedJob(job) ? 'Next' : 'Working'));
  const completed = past.tickets.filter((ticket) => ticket.outcome === 'Completed');
  const total = workers.activity.length + completed.length;
  const done = completed.length;
  const percent =
    total && workers.activity.every(({ worker }) => worker.percent !== null)
      ? Math.round((done * 100 + workers.activity.reduce((sum, item) => sum + (item.worker.percent ?? 0), 0)) / total)
      : null;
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
  const sections = [
    { title: 'Needs you', items: workers.activity.filter(({ worker }) => worker.state === 'human-review') },
    {
      title: 'Working',
      items: workers.activity.filter(
        ({ worker }) => worker.state !== 'human-review' && worker.state !== 'todo' && worker.state !== 'parked',
      ),
    },
    {
      title: 'Next',
      items: workers.activity.filter(({ worker }) => worker.state === 'todo' || worker.state === 'parked'),
    },
  ];
  return (
    <div className="activity-screen">
      <header className="activity-header">
        <GlassOrb size="sm" aria-label="Back" onClick={() => navigate('/all')}>
          <Icon name="caretLeft" />
        </GlassOrb>
        <h1>Activity</h1>
      </header>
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
          {(jobs.isLoading || workers.loading || past.loading || (admin && allGames.isLoading)) && (
            <p role="status">Loading activity…</p>
          )}
          {!(jobs.isLoading || workers.loading || past.loading || (admin && allGames.isLoading)) &&
            workers.activity.length === 0 &&
            past.tickets.length === 0 &&
            scopedJobs.length === 0 && <p>No activity yet.</p>}
          <GlassPane className="activity-summary">
            <div>
              <strong>Activity</strong>
              <span>{percent === null ? '—' : `${percent}%`}</span>
            </div>
            {percent !== null && <GlassProgress label="Activity progress" value={percent} />}
            <small>
              {done} done · {sections[1]!.items.length + jobsForSection('Working').length} working
            </small>
          </GlassPane>
          {(workers.error ||
            past.error ||
            artifacts.some((query) => query.isError) ||
            detailQueries.some((query) => query.isError) ||
            adminJobs.isError ||
            jobs.isError ||
            allGames.isError) && <p role="alert">Some activity is unavailable.</p>}
          {sections.map(
            (section) =>
              (section.items.length > 0 || jobsForSection(section.title).length > 0) && (
                <section key={section.title}>
                  <h2>
                    {section.title} <span>{section.items.length + jobsForSection(section.title).length}</span>
                  </h2>
                  {section.items.map(({ gameId, worker }) => (
                    <button
                      className="activity-row-button"
                      type="button"
                      key={`${gameId}:${worker.ticket}`}
                      onClick={() =>
                        setConversation({
                          owner: creatorId,
                          target: { gameId, ticket: worker.ticket, title: worker.title },
                        })
                      }
                    >
                      {worker.percent === null ? (
                        <GlassRow>
                          <span>{worker.title}</span>
                          <GlassStatus
                            tone={section.title === 'Needs you' ? 'you' : section.title === 'Next' ? 'wait' : 'work'}
                          >
                            {worker.state === 'parked'
                              ? 'Parked'
                              : worker.state === 'error'
                                ? 'Stopped'
                                : worker.state === 'ci-wait'
                                  ? 'Waiting for checks'
                                  : section.title === 'Needs you'
                                    ? 'Waiting on you'
                                    : section.title === 'Next'
                                      ? 'Queued'
                                      : 'Working'}
                          </GlassStatus>
                          <span>{worker.last ?? ''}</span>
                        </GlassRow>
                      ) : (
                        <GlassActivityRow
                          title={worker.title}
                          detail={worker.last ?? ''}
                          progress={worker.percent}
                          state={section.title === 'Needs you' ? 'you' : section.title === 'Next' ? 'wait' : 'work'}
                          status={
                            worker.state === 'parked'
                              ? 'Parked'
                              : worker.state === 'error'
                                ? 'Stopped'
                                : worker.state === 'ci-wait'
                                  ? 'Waiting for checks'
                                  : section.title === 'Needs you'
                                    ? 'Waiting on you'
                                    : section.title === 'Next'
                                      ? 'Queued'
                                      : 'Working'
                          }
                        />
                      )}
                    </button>
                  ))}
                  {jobsForSection(section.title).map((job) => (
                    <button
                      className="activity-row-button"
                      type="button"
                      key={job.id}
                      onClick={() => openConversation(job.id)}
                    >
                      {job.progressPercent == null ? (
                        <GlassRow>
                          <span>{job.plan.title}</span>
                          <GlassStatus tone={queuedJob(job) ? 'wait' : 'work'}>
                            {job.stage === 'paused' || job.stage === 'out_of_budget'
                              ? 'Paused'
                              : job.stage === 'parked'
                                ? 'Parked'
                                : queuedJob(job)
                                  ? 'Queued'
                                  : 'Working'}
                          </GlassStatus>
                          <span>{job.stageText ?? ''}</span>
                        </GlassRow>
                      ) : (
                        <GlassActivityRow
                          title={job.plan.title}
                          detail={job.stageText ?? ''}
                          progress={job.progressPercent}
                          state={queuedJob(job) ? 'wait' : 'work'}
                          status={
                            job.stage === 'paused' || job.stage === 'out_of_budget'
                              ? 'Paused'
                              : job.stage === 'parked'
                                ? 'Parked'
                                : queuedJob(job)
                                  ? 'Queued'
                                  : 'Working'
                          }
                        />
                      )}
                    </button>
                  ))}
                </section>
              ),
          )}
          {(past.tickets.length > 0 || closedJobs.length > 0) && (
            <section>
              <h2>
                Closed <span>{past.tickets.length + closedJobs.length}</span>
              </h2>
              {closedJobs.map((job) => (
                <button
                  className="activity-row-button"
                  type="button"
                  key={job.id}
                  onClick={() => openConversation(job.id)}
                >
                  <GlassRow>
                    <span>{job.plan.title}</span>
                    <GlassStatus tone={job.state === 'done' ? 'done' : 'wait'}>
                      {job.state === 'done' ? 'Done' : job.state === 'cancelled' ? 'Cancelled' : 'Failed'}
                    </GlassStatus>
                  </GlassRow>
                </button>
              ))}
              {past.tickets.map((ticket) => (
                <div className="activity-closed-row" key={`${ticket.gameId}:${ticket.ticket}`}>
                  <button
                    className="activity-row-button"
                    type="button"
                    onClick={() =>
                      setConversation({
                        owner: creatorId,
                        target: { gameId: ticket.gameId, ticket: ticket.ticket, title: ticket.title },
                      })
                    }
                  >
                    {ticket.outcome === 'Completed' ? (
                      <GlassActivityRow title={ticket.title} detail="" progress={100} state="done" status="Done" />
                    ) : (
                      <GlassRow>
                        <span>{ticket.title}</span>
                        <GlassStatus tone="wait">{ticket.outcome}</GlassStatus>
                      </GlassRow>
                    )}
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
            </section>
          )}
          <section data-parity-live="true">
            <h2>Artifacts</h2>
            <div className="activity-artifacts">
              {detailQueries.flatMap((query, index) =>
                (query.isError ? [] : (query.data?.media ?? []))
                  .filter((item) => item.kind !== 'audio')
                  .map((item) => (
                    <figure key={`${visibleTickets[index]!.gameId}:${visibleTickets[index]!.ticket}:${item.id}`}>
                      {item.kind === 'image' ? (
                        <img src={blobUrl(item.blobId)} alt={item.caption ?? 'Ticket artifact'} loading="lazy" />
                      ) : (
                        <video
                          src={blobUrl(item.blobId)}
                          controls
                          playsInline
                          preload="metadata"
                          aria-label={item.caption ?? undefined}
                        />
                      )}
                      <figcaption>
                        #{visibleTickets[index]!.ticket} ·{' '}
                        {item.capturedAt ? new Date(item.capturedAt).toLocaleString() : 'Capture time unavailable'}
                      </figcaption>
                    </figure>
                  )),
              )}
              {artifacts.flatMap((query, gameIndex) =>
                (query.isError ? [] : (query.data?.rounds ?? [])).flatMap((round) =>
                  round.media
                    .filter((item) => item.kind !== 'audio' && item.role !== 'target')
                    .map((item, index) => (
                      <figure key={`${roundRequests[gameIndex]!.gameId}:${round.id}:${index}`}>
                        <RoundMedia media={[item]} />
                        <figcaption>
                          #{round.ticket} ·{' '}
                          {item.meta?.created_at
                            ? new Date(item.meta.created_at).toLocaleString()
                            : 'Capture time unavailable'}
                        </figcaption>
                      </figure>
                    )),
                ),
              )}
            </div>
            {(visibleTickets.length < tickets.length ||
              artifacts.some(
                (query, index) =>
                  roundRequests[index]?.page === artifactPages - 1 && (query.data?.rounds.length ?? 0) === 20,
              )) && <GlassButton onClick={() => setArtifactPages((pages) => pages + 1)}>More artifacts</GlassButton>}
          </section>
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
    </div>
  );
}
