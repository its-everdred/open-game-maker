import { GlassActivityBanner } from '../../components/glass';
import { Icon } from '../../components/Icon';
import { TERMINAL_JOB_STATES, type GameSummary, type JobView } from './types';

/** Show actual active work and open the corresponding game's activity. */
export function HomeActivity({
  games,
  jobs,
  onOpen,
}: {
  games: GameSummary[];
  jobs: JobView[];
  onOpen(gameId: string): void;
}) {
  const active = jobs.filter(
    (job) => !TERMINAL_JOB_STATES.has(job.state) && games.some((game) => game.id === job.gameId),
  );
  const first = active[0];
  const game = games.find((item) => item.id === first?.gameId);
  if (!first || !game) return null;
  const progress = first.progressPercent;
  return (
    <GlassActivityBanner
      className="games-home-activity"
      endIcon={<Icon name="home-activity-next" />}
      onClick={() => onOpen(game.id)}
    >
      {active.length} {active.length === 1 ? 'job' : 'jobs'} working · {game.title}
      {typeof progress === 'number' && Number.isFinite(progress)
        ? ` ${Math.round(Math.max(0, Math.min(100, progress)))}%`
        : ''}
    </GlassActivityBanner>
  );
}
