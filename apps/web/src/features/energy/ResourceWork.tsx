import { useId, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ResourceGame, ResourceShare, ResourceTask } from '@ogm/contracts/browser';
import { GlassWorkCard } from '../../components/glass';
import { api } from '../../lib/api/client';
import { useSession } from '../../lib/api/session';
import type { Round } from '../../routes/review/RoundReviews';
import { usePastTickets } from '../worker-builds/usePastTickets';
import { useWorkers } from '../worker-builds/useWorkers';

type WorkPeriod = { startsAt: string; resetsAt: string };
const ACTIVE_TICKET_STATES = new Set(['in-progress', 'rework', 'ci-wait', 'merging', 'human-review']);

function percent(value: number | null) {
  if (value === null) return 'Unknown';
  if (value > 0 && value < 0.1) return '<0.1%';
  return `${Math.round(value * 10) / 10}%`;
}

export function ResourceAmount({ resource, value }: { resource: 'minerals' | 'gas'; value: number | null }) {
  const name = resource === 'minerals' ? 'Minerals' : 'Gas';
  return (
    <span className="resource-share" role="img" aria-label={`${name}: ${percent(value)}`}>
      <img src={`/resources/${resource}.svg`} width="18" height="18" alt="" />
      <span>{value === null ? '—' : percent(value)}</span>
    </span>
  );
}

export function Share({ mineralsPercent, gasPercent }: ResourceShare) {
  return (
    <>
      <ResourceAmount resource="minerals" value={mineralsPercent} />
      <ResourceAmount resource="gas" value={gasPercent} />
    </>
  );
}

export function ResourceDisclosure({
  title,
  detail,
  image,
  metrics,
  children,
}: {
  title: string;
  detail?: string;
  image?: string | null;
  metrics?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="resource-disclosure">
      <GlassWorkCard
        title={title}
        detail={detail}
        image={image}
        metrics={metrics}
        disclosure={{ expanded, controls: id, toggle: () => setExpanded((current) => !current) }}
      />
      <div id={id} hidden={!expanded}>
        {expanded && children}
      </div>
    </div>
  );
}

function Tasks({ tasks, label }: { tasks: ResourceTask[]; label: string }) {
  return (
    <ul className="resource-list" aria-label={label}>
      {tasks.map((task) => (
        <li key={task.id}>
          <GlassWorkCard title={task.title} detail={task.detail} image={task.imageUrl} metrics={<Share {...task} />} />
        </li>
      ))}
    </ul>
  );
}

function linkedTickets(game: ResourceGame) {
  return new Set([...game.active, ...game.previous].flatMap(({ ticketIds }) => ticketIds ?? []));
}

function trackerTask(ticket: string, title: string): ResourceTask {
  return {
    id: `ticket:${ticket}`,
    ticketIds: [ticket],
    title,
    imageUrl: null,
    mineralsPercent: null,
    gasPercent: null,
  };
}

function useTrackerWorkImages(game: ResourceGame, accountId: string | undefined, tasks: ResourceTask[]) {
  // The activity feed includes answered rounds. Editors with shared access can still use open review stills.
  const query = useQuery({
    queryKey: ['resource-work-images', game.id, accountId, game.canReadActivity],
    enabled: Boolean(accountId && tasks.length),
    queryFn: ({ signal }) =>
      api<{ rounds: Round[] }>(
        `/games/${encodeURIComponent(game.id)}/review-rounds?includeGameplay=1${game.canReadActivity ? '&activity=1' : ''}`,
        { signal },
      ),
    staleTime: 60_000,
    retry: false,
  });
  const images = new Map<string, string>();
  for (const round of query.data?.rounds ?? []) {
    const still = round.media.find((media) => media.kind === 'still' && media.role !== 'target' && media.url);
    if (still?.url && !images.has(round.ticket)) images.set(round.ticket, still.url);
  }
  return tasks.map((task) => ({ ...task, imageUrl: images.get(task.ticketIds?.[0] ?? '') ?? null }));
}

function PreviousWork({ game, period }: { game: ResourceGame; period?: WorkPeriod }) {
  const { data: session } = useSession();
  const history = usePastTickets(period ? [game] : [], session?.user.id);
  const linked = linkedTickets(game);
  const start = period ? Date.parse(period.startsAt) : 0;
  const end = period ? Math.min(Date.now(), Date.parse(period.resetsAt)) : 0;
  const trackerOnly = history.tickets.flatMap(({ ticket, title, outcome, closedAt, jobId }) => {
    const closed = Date.parse(closedAt);
    return outcome === 'Completed' && !jobId && !linked.has(ticket) && closed >= start && closed <= end
      ? [trackerTask(ticket, title)]
      : [];
  });
  const trackerTasks = useTrackerWorkImages(game, session?.user.id, trackerOnly);
  const tasks = [...game.previous, ...trackerTasks];
  if (tasks.length) return <Tasks tasks={tasks} label="Previous work" />;
  if (history.loading) return <p>Loading…</p>;
  return <p>{history.error ? 'Previous work unavailable' : 'No work shipped this period'}</p>;
}

export function GameWork({ game, period }: { game: ResourceGame; period?: WorkPeriod }) {
  const { data: session } = useSession();
  const workers = useWorkers(period ? [game] : [], game.id, session?.user.id, game.canReadActivity, 30_000);
  const linked = linkedTickets(game);
  const trackerOnly = workers.activity.flatMap(({ worker }) =>
    !linked.has(worker.ticket) && (worker.running || ACTIVE_TICKET_STATES.has(worker.state ?? ''))
      ? [trackerTask(worker.ticket, worker.title)]
      : [],
  );
  const trackerTasks = useTrackerWorkImages(game, session?.user.id, trackerOnly);
  const active = [...game.active, ...trackerTasks];
  return (
    <div className="resource-list">
      <h2>Active agents</h2>
      {active.length ? (
        <Tasks tasks={active} label="Active agents" />
      ) : (
        <p>{workers.loading ? 'Loading…' : workers.error ? 'Active agents unavailable' : 'No active agents'}</p>
      )}
      <ResourceDisclosure title="Previous work">
        <PreviousWork game={game} period={period} />
      </ResourceDisclosure>
    </div>
  );
}

export function GameUsage({ games, period }: { games: ResourceGame[]; period?: WorkPeriod }) {
  return games.length ? (
    <ul className="resource-list" aria-label="Games">
      {games.map((game) => (
        <li key={game.id}>
          <ResourceDisclosure title={game.title} image={game.imageUrl} metrics={<Share {...game} />}>
            <GameWork game={game} period={period} />
          </ResourceDisclosure>
        </li>
      ))}
    </ul>
  ) : (
    <p>No games with resource activity</p>
  );
}
