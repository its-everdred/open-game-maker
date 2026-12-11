import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QaReviewDaemon } from '../../src/qa/daemon.js';
import { writeQaState, readQaState } from '../../src/qa/state.js';
import { makeDeps } from '../helpers.js';

const start = vi.hoisted(() => vi.fn());
vi.mock('../../src/qa/daemon.js', () => ({ startQaReviewDaemon: start }));
import { beginQaReviewDaemon, endQaReviewDaemon } from '../../src/qa/daemon-lifecycle.js';

function setup() {
  const deps = makeDeps();
  deps.config.qaAiurReleaseDir = '/qa-release';
  writeQaState(deps.db, {
    userId: 'qa-user',
    email: 'qa@example.test',
    gameId: 'qa-game',
    decisions: [],
    received: [],
    daemonDecisions: { old: 'dec-old' },
  });
  const daemon = {
    client: {},
    seed: vi.fn(),
    received: vi.fn(),
    stop: vi.fn().mockResolvedValue(undefined),
  } as unknown as QaReviewDaemon;
  return { deps, daemon };
}

beforeEach(() => start.mockReset());

describe('isolated QA daemon lifecycle', () => {
  it('only lets the run that started it stop it and clears abandoned review fixtures', async () => {
    const { deps, daemon } = setup();
    start.mockResolvedValue(daemon);
    await beginQaReviewDaemon(deps, 'first');
    await expect(beginQaReviewDaemon(deps, 'second')).rejects.toMatchObject({ status: 409 });
    await expect(endQaReviewDaemon(deps, 'second')).rejects.toMatchObject({ status: 409 });
    expect(daemon.stop).not.toHaveBeenCalled();
    await endQaReviewDaemon(deps, 'first');
    expect(daemon.stop).toHaveBeenCalledOnce();
    expect(deps.qaReviewDaemon).toBeUndefined();
    expect(readQaState(deps.db)?.daemonDecisions).toEqual({});
  });

  it('stops a launch cancelled before startup completes', async () => {
    const { deps, daemon } = setup();
    let finish!: (value: QaReviewDaemon) => void;
    start.mockReturnValue(
      new Promise<QaReviewDaemon>((resolve) => {
        finish = resolve;
      }),
    );
    const beginning = beginQaReviewDaemon(deps, 'lease');
    const ending = endQaReviewDaemon(deps, 'lease');
    finish(daemon);
    await expect(beginning).rejects.toMatchObject({ code: 'qa_daemon_cancelled' });
    await ending;
    expect(daemon.stop).toHaveBeenCalledOnce();
    expect(deps.qaReviewDaemon).toBeUndefined();
  });
});
