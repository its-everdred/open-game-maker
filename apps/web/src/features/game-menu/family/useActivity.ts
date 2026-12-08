import { useSession } from '../../../lib/api/session';
import { useMyJobs } from '../../build-chat/jobs';
import { useWorkers } from '../../worker-builds/useWorkers';
import { jobBucket } from '../../../routes/activity/useActivityGames';
import { workRows, type WorkState } from '../model';

/** The game's work, one row per ticket; a ticket waiting for review needs the creator. */
export function useActivity(gameId: string) {
  const creatorId = useSession().data?.user.id;
  const { workers, loading, error } = useWorkers([{ id: gameId }], undefined, creatorId);
  const { jobs } = useMyJobs();
  const review = workers.filter((worker) => worker.state === 'human-review');
  const rows = [
    ...review.map((worker) => ({
      key: worker.ticket,
      ticket: worker.ticket.slice(gameId.length + 1),
      title: worker.title,
      state: 'wait' as WorkState,
      jobId: undefined as string | undefined,
    })),
    ...workRows(gameId, workers, jobs, new Set()),
  ];
  // Rows are keyed by worker ticket or, for a build with no worker yet, by job.
  const queued = new Set([
    ...workers.filter((worker) => worker.state === 'todo' || worker.state === 'parked').map((worker) => worker.ticket),
    ...jobs.filter((job) => jobBucket(job) === 'next').map((job) => `job:${job.id}`),
  ]);
  return { rows, queued, loading, error, creatorId };
}
