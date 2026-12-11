import type { AppDeps } from '../app/types.js';
import { HttpError } from '../app/errors.js';
import { startQaReviewDaemon, type QaReviewDaemon } from './daemon.js';
import { readQaState } from './state.js';
import { deleteReviewFixtures } from './fixtures.js';

type Entry = { lease: string; promise: Promise<QaReviewDaemon>; cancelled: boolean; timer?: NodeJS.Timeout };
const running = new WeakMap<AppDeps, Entry>();
const MAX_LIFETIME_MS = 45 * 60_000;

export async function beginQaReviewDaemon(deps: AppDeps, lease: string): Promise<void> {
  if (!readQaState(deps.db)) throw new HttpError(409, 'qa_account_missing');
  if (!deps.config.qaAiurReleaseDir) throw new HttpError(503, 'qa_daemon_not_configured');
  if (running.has(deps) || deps.qaReviewDaemon) throw new HttpError(409, 'qa_daemon_already_running');
  const entry: Entry = { lease, promise: startQaReviewDaemon(deps.config.qaAiurReleaseDir), cancelled: false };
  running.set(deps, entry);
  try {
    const daemon = await entry.promise;
    if (entry.cancelled) {
      throw new HttpError(409, 'qa_daemon_cancelled');
    }
    deps.qaReviewDaemon = daemon;
    entry.timer = setTimeout(() => {
      void endQaReviewDaemon(deps).catch((error: Error) =>
        deps.log({ event: 'qa_daemon_stop_failed', error: error.name }),
      );
    }, MAX_LIFETIME_MS);
    entry.timer.unref();
  } catch (error) {
    if (running.get(deps) === entry) running.delete(deps);
    throw error;
  }
}

export async function endQaReviewDaemon(deps: AppDeps, lease?: string): Promise<void> {
  const entry = running.get(deps);
  if (!entry) return;
  if (lease !== undefined && lease !== entry.lease) throw new HttpError(409, 'qa_daemon_lease_mismatch');
  entry.cancelled = true;
  if (entry.timer) clearTimeout(entry.timer);
  let daemon: QaReviewDaemon;
  try {
    daemon = await entry.promise;
  } catch {
    running.delete(deps);
    return;
  }
  await daemon.stop();
  deleteReviewFixtures(deps);
  if (deps.qaReviewDaemon === daemon) delete deps.qaReviewDaemon;
  if (running.get(deps) === entry) running.delete(deps);
}
