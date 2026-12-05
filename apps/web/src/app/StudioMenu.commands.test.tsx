import { cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { GameMenuProvider } from './GameMenu';
import { StudioMenu } from './StudioMenu';

const state = vi.hoisted(() => ({
  me: undefined as Record<string, unknown> | undefined,
  calls: { creator: [] as unknown[], review: [] as unknown[], core: [] as unknown[] },
}));
const empty = { commands: [], targets: [], sessions: [], error: false, loading: false };

vi.mock('../features/build-chat/jobs', () => ({
  isTerminal: () => false,
  useMyJobs: () => ({ jobs: [], active: [], games: [] }),
  setJobPaused: vi.fn(),
}));
vi.mock('../features/worker-builds/useWorkers', () => ({
  useWorkers: () => ({ workers: [], feeds: [], error: false, loading: false }),
}));
vi.mock('../features/worker-builds/useAdminReviewGames', () => ({
  useAdminReviewGames: () => ({ data: undefined, isError: false, isLoading: false }),
}));
vi.mock('../features/worker-builds/useWorkerReviews', () => ({
  useWorkerReviews: () => ({ reviews: [], error: false, loading: false }),
}));
vi.mock('../features/worker-builds/useWorkerFinishes', () => ({
  useWorkerFinishes: () => ({ finished: [], dismiss: vi.fn() }),
}));
vi.mock('../features/worker-builds/usePastTickets', () => ({
  usePastTickets: () => ({ tickets: [], error: false, loading: false }),
}));
vi.mock('../features/commands-inbox/commands', () => ({
  useCreatorCommands: (creatorId: unknown) => (state.calls.creator.push(creatorId), empty),
  useCreatorReviewCommands: (creatorId: unknown) => (state.calls.review.push(creatorId), empty),
  useCoreReviewCommands: (creatorId: unknown) => (state.calls.core.push(creatorId), empty),
}));
vi.mock('../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'u_member' } } }) }));
vi.mock('../routes/admin/api', () => ({ useAdminMe: () => ({ data: state.me, attested: true }) }));
vi.mock('../features/executor-thread/thread', () => ({
  closeThread: vi.fn(),
  openThread: vi.fn(),
  useThreadAccess: () => false,
  useThreadPolling: vi.fn(),
  useUnreadReplies: () => 0,
}));

afterEach(() => {
  cleanup();
  state.me = undefined;
  state.calls = { creator: [], review: [], core: [] };
});

function renderMenu() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/all']}>
        <GameMenuProvider>
          <StudioMenu />
        </GameMenuProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return [...new Set([...state.calls.creator, ...state.calls.review, ...state.calls.core])];
}

const creator = { capability: 'creator', platformRole: 'none' };

// #1782: a family creator who is not the instance owner polled /me/commands and /me/core-commands into 403s on every
// game page, and the production game-health matrix counted each one as a P0 failure.
it('never asks for Commands as a creator the API says cannot read them', () => {
  state.me = { ...creator, commandOwner: false };
  expect(renderMenu()).toEqual([undefined]);
});

it('reads Commands as the instance owner', () => {
  state.me = { ...creator, commandOwner: true };
  expect(renderMenu()).toContain('u_member');
});

it('waits for the account before asking, and keeps the inbox on an API that predates the field', () => {
  expect(renderMenu()).toEqual([undefined]);
  cleanup();
  state.calls = { creator: [], review: [], core: [] };
  state.me = creator;
  expect(renderMenu()).toContain('u_member');
});
