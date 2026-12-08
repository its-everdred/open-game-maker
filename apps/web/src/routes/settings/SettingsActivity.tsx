import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { isTerminal } from '../../features/build-chat/jobs';
import { useWorkers } from '../../features/worker-builds/useWorkers';
import { countLine, jobBucket, useActivityGames, workerBucket } from '../activity/useActivityGames';

/** The Activity row, for accounts that have activity to see. */
export function SettingsActivity() {
  const { creatorId, games, jobs } = useActivityGames();
  const workers = useWorkers(games, undefined, creatorId, true);
  if (!creatorId) return null;
  const buckets = [
    ...workers.activity.map(({ worker }) => workerBucket(worker)),
    ...jobs.jobs.filter((job) => !isTerminal(job.state) && games.some((game) => game.id === job.gameId)).map(jobBucket),
  ];
  return (
    <Link className="settings-row" to="/all/activity">
      <span className="settings-icon settings-icon-activity">
        <Icon name="activity" />
      </span>
      <span className="settings-grow">
        Activity
        {!workers.loading && !workers.error && <small>{countLine(buckets)}</small>}
      </span>
      <Icon name="caretRight" />
    </Link>
  );
}
