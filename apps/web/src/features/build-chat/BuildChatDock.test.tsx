import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiurComposer as ComposerElement } from '@aiur/conversation';
import { queryClient } from '../../app/query';
import { AIUR_CONVERSATION_TAG } from '../aiur/embed';
import { BuildChatDock } from './BuildChatDock';
import { useDock } from './dock';
import { buildChatJob } from './test-fixtures';

const jobState = vi.hoisted(() => ({ jobs: [] as unknown[] }));
const sessionState = vi.hoisted(() => ({ userId: '' }));
const api = vi.hoisted(() => vi.fn());
const chatListeners = vi.hoisted(() => new Map<string, (message: Record<string, unknown>, sequence: number) => void>());

vi.mock('./jobs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./jobs')>()),
  cancelJob: vi.fn(),
  useBudgetUnitLabel: () => 'coins',
  useMyJobs: () => ({ jobs: jobState.jobs }),
}));

vi.mock('../../lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/api/client')>()),
  api,
}));
vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: sessionState.userId ? { user: { id: sessionState.userId } } : undefined }),
}));

vi.mock('./stream', async (importOriginal) => {
  const original = await importOriginal<typeof import('./stream')>();
  return {
    ...original,
    subscribeChat: vi.fn(
      (jobId: string, _since: number, listener: (message: Record<string, unknown>, sequence: number) => void) => {
        chatListeners.set(jobId, listener);
        return () => chatListeners.delete(jobId);
      },
    ),
  };
});

beforeEach(() => {
  useDock.getState().reset();
  sessionState.userId = '';
  localStorage.clear();
  api.mockReset();
  jobState.jobs = [];
  chatListeners.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('BuildChatDock', () => {
  it('targets voice at the private bug conversation', async () => {
    sessionState.userId = 'creator';
    api.mockResolvedValue({ token: 'token', url: 'wss://voice.example', expires_at: '2099-01-01T00:00:00Z' });
    renderDock();
    act(() => {
      const draft = { gameId: 'g_1', branchId: 'main', title: 'Bug report' };
      useDock.getState().startEdit(draft);
      useDock.getState().admitted('c_00000000-0000-4000-8000-000000000001', draft);
    });
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/voice/token',
        expect.objectContaining({
          json: {
            target: expect.objectContaining({
              kind: 'edit',
              game_id: 'g_1',
              creator_id: 'creator',
              job_id: 'c_00000000-0000-4000-8000-000000000001',
            }),
          },
        }),
      ),
    );
  });
  it('starts an individual editor conversation without admitting a build job', async () => {
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST')
        return {
          conversationId: 'c_00000000-0000-4000-8000-000000000001',
          messageId: 'm_00000000-0000-4000-8000-000000000001',
        };
      if (path.includes('/messages')) return { messages: [], nextSince: 0, sync: 'current' };
      return { conversations: [] };
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Hello');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/games/g_1/conversations',
        expect.objectContaining({
          method: 'POST',
          json: expect.objectContaining({ kind: 'edit', text: 'Hello' }),
        }),
      ),
    );
    expect(api).not.toHaveBeenCalledWith('/jobs', expect.anything());
    expect(useDock.getState().openJobId).toBe('c_00000000-0000-4000-8000-000000000001');
  });

  it('reopens the creator’s existing editor conversation', async () => {
    const conversationId = 'c_00000000-0000-4000-8000-000000000002';
    api.mockImplementation(async (path: string) => {
      if (path === '/games/g_1/conversations')
        return { conversations: [{ id: conversationId, kind: 'edit', branchId: 'main' }] };
      if (path.includes('/messages'))
        return {
          messages: [
            { seq: 1, id: 'm_1', at: '2026-12-03T12:00:00Z', actor: 'agent', kind: 'text', text: 'Welcome back' },
          ],
          nextSince: 1,
          sync: 'current',
        };
      throw new Error('unexpected request');
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(useDock.getState().openJobId).toBe(conversationId);
    expect(api).not.toHaveBeenCalledWith('/jobs', expect.anything());
  });

  it('resumes an unfinished opening before reopening its editor chat', async () => {
    const conversationId = 'c_00000000-0000-4000-8000-000000000002';
    api.mockImplementation(async (path: string) => {
      if (path === '/games/g_1/conversations')
        return { conversations: [{ id: conversationId, kind: 'edit', branchId: 'main', phase: 'held' }] };
      if (path.endsWith('/resume')) return { conversationId };
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      throw new Error('unexpected request');
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        `/games/g_1/conversations/${conversationId}/resume`,
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(useDock.getState().openJobId).toBe(conversationId);
  });

  it('reopens a previous private bug conversation from the editor', async () => {
    const conversationId = 'c_00000000-0000-4000-8000-000000000004';
    api.mockImplementation(async (path: string) => {
      if (path === '/games/g_1/conversations')
        return {
          conversations: [{ id: conversationId, kind: 'repair', branchId: 'main', createdAt: '2026-12-03T12:00:00Z' }],
        };
      if (path.includes('/messages'))
        return {
          messages: [
            { seq: 1, id: 'm_1', at: '2026-12-03T12:00:00Z', actor: 'agent', kind: 'text', text: 'I found the bug' },
          ],
          nextSince: 1,
        };
      throw new Error('unexpected request');
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    fireEvent.click(await screen.findByRole('button', { name: /Bug report/ }));
    expect(await screen.findByText('I found the bug')).toBeInTheDocument();
    expect(useDock.getState().openJobId).toBe(conversationId);
  });

  it('waits for history before sending so a slow reopen cannot start another agent', async () => {
    let finishHistory: (value: unknown) => void = () => undefined;
    const conversationId = 'c_00000000-0000-4000-8000-000000000003';
    api.mockImplementation((path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations') return new Promise((resolve) => (finishHistory = resolve));
      if (path.includes('/messages') && init?.method === 'POST') return Promise.resolve({ id: 'm_sent' });
      return Promise.resolve({ messages: [], nextSince: 0 });
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    const composer = document.querySelector('aiur-composer') as ComposerElement;
    await waitFor(() => expect(composer.onSend).toBeTypeOf('function'));
    let pending: Promise<unknown> | undefined;
    act(() => {
      pending = Promise.resolve(composer.onSend!('Continue', []));
    });
    await act(async () => {
      finishHistory({ conversations: [{ id: conversationId, kind: 'edit', branchId: 'main' }] });
      await pending;
    });
    expect(api).toHaveBeenCalledWith(
      `/games/g_1/conversations/${conversationId}/messages`,
      expect.objectContaining({ method: 'POST', json: expect.objectContaining({ text: 'Continue' }) }),
    );
    expect(api).not.toHaveBeenCalledWith('/games/g_1/conversations', expect.objectContaining({ method: 'POST' }));
  });

  it('sends a typed follow-up to the conversation started by voice after the initial lookup', async () => {
    sessionState.userId = 'creator';
    const conversationId = 'c_00000000-0000-4000-8000-000000000003';
    let historyReads = 0;
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/voice/token')
        return { token: 'token', url: 'wss://voice.example', expires_at: '2099-01-01T00:00:00Z' };
      if (path === '/games/g_1/conversations' && init?.method !== 'POST') {
        historyReads += 1;
        return {
          conversations:
            historyReads === 1 ? [] : [{ id: conversationId, kind: 'edit', branchId: 'main', phase: 'released' }],
        };
      }
      if (path.endsWith('/messages') && init?.method === 'POST') return { id: 'm_sent' };
      return { messages: [], nextSince: 0 };
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await waitFor(() => expect(historyReads).toBe(1));
    await send('Continue');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        `/games/g_1/conversations/${conversationId}/messages`,
        expect.objectContaining({ method: 'POST', json: expect.objectContaining({ text: 'Continue' }) }),
      ),
    );
    expect(api).not.toHaveBeenCalledWith('/games/g_1/conversations', expect.objectContaining({ method: 'POST' }));
  });
  it('remounts chat state when switching jobs', async () => {
    const first = buildChatJob({ id: 'j_first' });
    const second = buildChatJob({ id: 'j_second', plan: { ...first.plan, title: 'Second build' } });
    jobState.jobs = [first, second];
    renderDock();

    act(() => useDock.getState().openChat(first.id, [first, second]));
    await waitFor(() => expect(chatListeners.has(first.id)).toBe(true));
    act(() =>
      chatListeners.get(first.id)?.(
        {
          id: 'm_old',
          job_id: first.id,
          at: '2026-11-01T09:00:00Z',
          actor: 'agent',
          kind: 'text',
          text: 'Old job message',
        },
        1,
      ),
    );
    expect(screen.getByText('Old job message')).toBeInTheDocument();

    act(() => useDock.getState().openChat(second.id, [first, second]));

    expect(screen.queryByText('Old job message')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Second build' })).toBeInTheDocument();
  });

  it('uses the aiur composer in the dock', () => {
    const job = buildChatJob();
    jobState.jobs = [job];
    renderDock();
    act(() => useDock.getState().openChat(job.id, [job]));
    expect(document.querySelector('aiur-composer')).not.toBeNull();
  });

  it('shows optimistic text while a chat post is pending', async () => {
    const job = buildChatJob();
    jobState.jobs = [job];
    let resolvePost: (value: unknown) => void = () => undefined;
    api.mockReturnValue(new Promise((resolve) => (resolvePost = resolve)));
    renderDock();
    act(() => useDock.getState().openChat(job.id, [job]));
    const composer = document.querySelector('aiur-composer') as ComposerElement;
    await waitFor(() => expect(composer.onSend).toBeTypeOf('function'));
    let pending: Promise<unknown> | undefined;
    await act(async () => {
      pending = Promise.resolve(composer.onSend!('Hello from dock', []));
      await Promise.resolve();
    });
    expect(screen.getByText('Hello from dock')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(`/jobs/${job.id}/chat`, {
      method: 'POST',
      reauthenticate: true,
      json: { text: 'Hello from dock' },
    });
    await act(async () => {
      resolvePost({ id: 'm_sent', job_id: job.id, at: '', actor: 'creator', kind: 'text', text: 'Hello from dock' });
      await pending;
    });
  });

  it('sends follow-up text into the new editor conversation', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST') return { conversationId: 'c_new' };
      if (path.includes('/messages') && init?.method === 'POST') return { id: 'm_sent' };
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      return { conversations: [] };
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    expect(screen.getByRole('heading', { name: 'Goblin Cellar' })).toBeInTheDocument();
    await send('Make the door glow');

    await waitFor(() => expect(useDock.getState()).toMatchObject({ view: 'chat', openJobId: 'c_new' }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['game-jobs', 'g_1'] });

    await send('And make it creak');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/games/g_1/conversations/c_new/messages', {
        method: 'POST',
        json: expect.objectContaining({ text: 'And make it creak' }),
      }),
    );
  });

  it('keeps the opening message while the conversation is admitted', async () => {
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST') return { conversationId: 'c_new' };
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      return { conversations: [] };
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Hello');
    expect(screen.getByText('Hello')).toBeInTheDocument();
    act(() => useDock.setState({ view: 'chat' }));
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('starts an editor conversation even when a build is running', async () => {
    const running = buildChatJob({ gameId: 'g_1', branchId: 'main' });
    jobState.jobs = [running];
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST') return { conversationId: 'c_new' };
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      return { conversations: [] };
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Hi');

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/games/g_1/conversations', expect.objectContaining({ method: 'POST' })),
    );
    expect(api).not.toHaveBeenCalledWith(`/jobs/${running.id}/chat`, expect.anything());
    expect(api).not.toHaveBeenCalledWith('/jobs', expect.anything());
  });

  it('starts an edit job from the chat of a finished build', async () => {
    const finished = buildChatJob({ id: 'j_old', state: 'done' });
    jobState.jobs = [finished];
    api.mockResolvedValue({ jobId: 'j_new', state: 'queued' });
    renderDock();

    act(() => useDock.getState().openChat(finished.id, [finished]));
    await send('Add a second door');

    await waitFor(() => expect(chatListeners.has('j_new')).toBe(true));
    expect(api).toHaveBeenCalledWith(
      '/jobs',
      expect.objectContaining({ json: expect.objectContaining({ gameId: finished.gameId, kind: 'feature' }) }),
    );
  });

  it('offers the scope chat over-budget actions and an admin retry for the edit slot', async () => {
    const refused = Object.assign(new Error('refused'), {
      status: 402,
      body: {
        error: 'allowance_exceeded',
        remainingMicroUsd: 100,
        resetsAt: '2026-11-03T07:00:00.000Z',
        offers: ['trim', 'queue', 'ask_admin'],
      },
    });
    api.mockImplementation(async (path: string, init?: { json?: { start?: string } }) => {
      if (path === '/games/g_1/conversations' && !init?.json) return { conversations: [] };
      if (path === '/budget/status') {
        return {
          remainingMicroUsd: 100,
          remainingPercent: 1,
          unitLabel: 'coins',
          resetsAt: '2026-11-03T07:00:00.000Z',
          freeSlots: { new_game: 0, edit: 1 },
          queued: [],
        };
      }
      if (init?.json?.start === 'at_reset') return { jobId: 'j_queued', state: 'queued' };
      throw refused;
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Make the door glow');

    fireEvent.click(await screen.findByRole('button', { name: 'Ask an admin' }));
    expect(await screen.findByText(/remain/)).toBeInTheDocument();
    // Enabled only because the edit slot (not the new-game slot) has room.
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(api).toHaveBeenCalledWith('/budget/status');
  });

  it('explains an Energy block by its window and keeps it, not the member allowance, while waiting on an admin', async () => {
    const refused = Object.assign(new Error('refused'), {
      status: 402,
      body: {
        error: 'energy_limit_reached',
        window: 'week',
        remainingMicroUsd: 0,
        resetsAt: '2026-11-09T08:00:00.000Z',
        offers: ['ask_admin'],
      },
    });
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method !== 'POST') return { conversations: [] };
      if (path === '/budget/status') {
        return {
          remainingMicroUsd: 5_000_000,
          remainingPercent: 100,
          unitLabel: 'coins',
          resetsAt: '2026-11-03T07:00:00.000Z',
          freeSlots: { new_game: 0, edit: 0 },
          queued: [],
        };
      }
      throw refused;
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Make the door glow');

    expect(await screen.findByText(/This build exceeds the overall build budget this week\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Queue for the reset' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ask an admin' }));
    const status = await screen.findByRole('region', { name: 'Allowance status' });
    expect(status).toHaveTextContent('This build exceeds the overall build budget this week.');
    expect(status).toHaveTextContent(new Date('2026-11-09T08:00:00.000Z').toLocaleString());
    expect(status).not.toHaveTextContent(/remain/);
    // The admin may raise the limit at any time; admission re-checks on retry.
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });

  it('does not create another conversation if history is unavailable', async () => {
    api.mockRejectedValue(new TypeError('network down'));
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Make the door glow');
    expect(await screen.findByText('Message not sent. (send: TypeError)')).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith('/games/g_1/conversations', expect.objectContaining({ method: 'POST' }));
  });

  it('reuses the admission key when the same message is sent again after a lost response', async () => {
    let attempts = 0;
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST') {
        if (attempts++ === 0) throw new TypeError('network down');
        return { conversationId: 'c_new' };
      }
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      return { conversations: [] };
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Make the door glow');
    expect(await screen.findByText('Message not sent. (send: TypeError)')).toBeInTheDocument();
    await send('Make the door glow');

    await waitFor(() => expect(useDock.getState().openJobId).toBe('c_new'));
    const keys = api.mock.calls
      .filter(([path, init]) => path === '/games/g_1/conversations' && init?.method === 'POST')
      .map(([, init]) => (init as { json: { idempotencyKey: string } }).json.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('starts the refused edit when the admin retry succeeds', async () => {
    let admitted = false;
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method !== 'POST') return { conversations: [] };
      if (path.includes('/messages')) return { messages: [], nextSince: 0 };
      if (path === '/budget/status') {
        return {
          remainingMicroUsd: 100,
          remainingPercent: 1,
          unitLabel: 'coins',
          resetsAt: '2026-11-03T07:00:00.000Z',
          freeSlots: { new_game: 0, edit: 1 },
          queued: [],
        };
      }
      if (admitted) return { conversationId: 'c_retry' };
      admitted = true;
      throw {
        status: 402,
        body: {
          error: 'allowance_exceeded',
          remainingMicroUsd: 100,
          resetsAt: '2026-11-03T07:00:00.000Z',
          offers: ['ask_admin'],
        },
      };
    });
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Make the door glow');
    fireEvent.click(await screen.findByRole('button', { name: 'Ask an admin' }));
    await screen.findByText(/remain/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(useDock.getState().openJobId).toBe('c_retry'));
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('leaves the dock closed when an admission finishes after the chat was closed', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    api.mockImplementation((path: string, init?: { method?: string }) =>
      path === '/games/g_1/conversations' && init?.method === 'POST'
        ? new Promise((done) => (resolve = done))
        : Promise.resolve({ conversations: [] }),
    );
    renderDock();

    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    const composer = document.querySelector('aiur-composer') as ComposerElement;
    await waitFor(() => expect(composer.onSend).toBeTypeOf('function'));
    let pending: Promise<unknown> | undefined;
    act(() => {
      pending = Promise.resolve(composer.onSend!('Make the door glow', []));
    });
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/games/g_1/conversations', expect.objectContaining({ method: 'POST' })),
    );
    act(() => useDock.getState().close([]));
    await act(async () => {
      resolve({ conversationId: 'c_late' });
      await pending;
    });

    expect(useDock.getState()).toMatchObject({ view: 'collapsed', openJobId: undefined });
  });

  // Editor feature scoping keeps its job list but hands the conversation to aiur's element once installed (#478, A2).
  it('hands the scoped job conversation to aiur’s element when installed', () => {
    if (!customElements.get(AIUR_CONVERSATION_TAG)) {
      customElements.define(
        AIUR_CONVERSATION_TAG,
        class extends HTMLElement {
          scope: unknown;
          features: unknown;
        },
      );
    }
    const job = buildChatJob();
    jobState.jobs = [job];
    renderDock();

    act(() => useDock.getState().openChat(job.id, [job]));

    const element = document.querySelector(AIUR_CONVERSATION_TAG);
    expect(element).not.toBeNull();
    expect(element).toHaveProperty('scope.conversation', `/api/v1/jobs/${job.id}/chat/messages`);
    expect(element).toHaveProperty('scope.tickets', ['57']);
    expect(document.querySelector('.build-chat-landscape-list')).not.toBeNull();
  });

  it('keeps draft input mounted when its stored opening arrives', async () => {
    if (!customElements.get(AIUR_CONVERSATION_TAG))
      customElements.define(AIUR_CONVERSATION_TAG, class extends HTMLElement {});
    let resolveMessages: (value: unknown) => void = () => undefined;
    api.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/games/g_1/conversations' && init?.method === 'POST') return { conversationId: 'c_new' };
      if (path.includes('/messages')) return new Promise((resolve) => (resolveMessages = resolve));
      return { conversations: [] };
    });
    renderDock();
    act(() => useDock.getState().startEdit({ gameId: 'g_1', branchId: 'main', title: 'Goblin Cellar' }));
    await send('Hello');
    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(document.querySelector(AIUR_CONVERSATION_TAG)).toBeNull();
    const composer = document.querySelector('aiur-composer') as ComposerElement;
    composer.value = 'Follow-up';
    await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('/c_new/messages?since=0')));
    await act(async () =>
      resolveMessages({
        messages: [
          { seq: 1, id: 'm_new', at: new Date().toISOString(), actor: 'creator', kind: 'text', text: 'Hello' },
        ],
        nextSince: 1,
      }),
    );
    expect(document.querySelector('aiur-composer')).toBe(composer);
    expect(composer.value).toBe('Follow-up');
    expect(document.querySelector(AIUR_CONVERSATION_TAG)).toBeNull();
  });
});

function renderDock() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <BuildChatDock />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function send(text: string) {
  const composer = document.querySelector('aiur-composer') as ComposerElement | null;
  if (!composer) throw new Error('Aiur composer is not available');
  await waitFor(() => expect(composer.onSend).toBeTypeOf('function'));
  composer.value = text;
  await act(async () => composer.send());
}
