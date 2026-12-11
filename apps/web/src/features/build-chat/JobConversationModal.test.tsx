import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AIUR_CONVERSATION_TAG } from '../aiur/embed';
import { JobConversationModal } from './JobConversationModal';
import { useConversation } from './conversation';

const state = vi.hoisted(() => ({
  canAdmin: true,
  jobs: [] as Array<{
    id: string;
    gameId: string;
    creatorId?: string;
    aiurIssueNumber: number | null;
    state: 'running';
    plan: { title: string };
  }>,
}));

vi.mock('./jobs', () => ({
  useMyJobs: () => ({ jobs: state.jobs, active: state.jobs, games: [] }),
  isTerminal: () => false,
  myJobsQueryKey: ['build-chat', 'jobs'],
}));

vi.mock('../../routes/admin/api', () => ({
  useAdminMe: () => ({
    attested: true,
    data: { capability: 'creator', platformRole: state.canAdmin ? 'admin' : 'none' },
  }),
}));

vi.mock('../worker-builds/useAdminReviewGames', () => ({
  useAdminReviewGames: () => ({ data: state.canAdmin ? { games: [{ id: 'g_2' }] } : null }),
}));

vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'admin' } } }) }));

vi.mock('./stream', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./stream')>()),
  subscribeChat: vi.fn(() => () => undefined),
}));

const calls: Array<{ url: string; method: string; body: unknown }> = [];

beforeEach(() => {
  calls.length = 0;
  state.canAdmin = true;
  state.jobs = [{ id: 'j_1', gameId: 'g_1', aiurIssueNumber: 478, state: 'running', plan: { title: 'Moon gate' } }];
  useConversation.setState({ jobId: undefined });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      return new Response(JSON.stringify({ status: 'answered' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('JobConversationModal', () => {
  it('stays closed until a job is opened', () => {
    renderModal();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the job conversation with the aiur composer', () => {
    useConversation.getState().open('j_1');
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Moon gate' })).toBeVisible();
    // Core #2423: the library dialog and its close orb.
    expect(screen.getByRole('dialog', { name: 'Moon gate' })).toHaveClass(
      'ogm-dialog',
      'conversation-sheet',
      'job-conversation-dialog',
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('ogm-glass-orb', 'job-conversation-close');
    expect(document.querySelector('aiur-composer')).not.toBeNull();
  });

  it('loads an authorized job outside the creator’s own job list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (input: RequestInfo | URL) =>
          new Response(
            JSON.stringify(
              String(input).endsWith('/jobs/j_2')
                ? { id: 'j_2', gameId: 'g_2', aiurIssueNumber: null, state: 'running', plan: { title: 'Another game' } }
                : { messages: [] },
            ),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    );
    useConversation.getState().open('j_2');
    const view = renderModal();
    expect(await screen.findByRole('dialog', { name: 'Another game' }, { timeout: 30000 })).toBeVisible();
    state.canAdmin = false;
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <JobConversationModal />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('dialog', { name: 'Another game' })).not.toBeInTheDocument();
  });

  it('asks for voice on a filed job through its ticket', async () => {
    state.jobs = [{ ...state.jobs[0]!, creatorId: 'admin' }];
    useConversation.getState().open('j_1');
    renderModal();
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/voice/token')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/voice/token')?.body).toEqual({
      target: { kind: 'build', game_id: 'g_1', job_id: 'j_1', ticket: '478', creator_id: 'admin' },
    });
  });

  // A bug report or edit waits in the queue before Aiur files its ticket. The voice contract refuses an empty ticket,
  // so this conversation's dictation and two-way voice both failed with a 400 until it asked as the job's edit (#2096).
  it('asks for voice on a job still waiting for its ticket as that job’s edit', async () => {
    state.jobs = [{ ...state.jobs[0]!, aiurIssueNumber: null, creatorId: 'admin' }];
    useConversation.getState().open('j_1');
    renderModal();
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/voice/token')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/voice/token')?.body).toEqual({
      target: {
        kind: 'edit',
        game_id: 'g_1',
        creator_id: 'admin',
        session_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        job_id: 'j_1',
      },
    });
  });

  it('closes on Escape and on the close button', () => {
    useConversation.getState().open('j_1');
    renderModal();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Moon gate' }), { key: 'Escape' });
    expect(useConversation.getState().jobId).toBeUndefined();
  });

  it('closes when the close button is pressed', () => {
    useConversation.getState().open('j_1');
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useConversation.getState().jobId).toBeUndefined();
  });

  it('forwards an answer from aiur’s conversation element to the job command route', async () => {
    if (!customElements.get(AIUR_CONVERSATION_TAG))
      customElements.define(AIUR_CONVERSATION_TAG, class extends HTMLElement {});
    useConversation.getState().open('j_1');
    renderModal();
    document
      .querySelector(AIUR_CONVERSATION_TAG)!
      .dispatchEvent(
        new CustomEvent('aiur-answer', { detail: { job_id: 'j_1', command_id: 'm_3', option_id: 'stone' } }),
      );
    await waitFor(() =>
      expect(calls).toContainEqual({
        url: '/api/v1/jobs/j_1/commands/m_3/answer',
        method: 'POST',
        body: { option_id: 'stone' },
      }),
    );
  });
});

function renderModal() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <JobConversationModal />
    </QueryClientProvider>,
  );
}
