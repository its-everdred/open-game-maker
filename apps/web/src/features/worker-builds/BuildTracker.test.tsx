import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Job } from '@ogm/contracts';
import { BuildPanel } from './BuildTracker';
import { pushUpdate, setUpdateOwner } from '../../lib/notify/slice';

vi.mock('./BuildOrder', () => ({ BuildOrder: () => <div>Build order screen</div> }));
vi.mock('./MissingMedia', () => ({ MissingMedia: ({ path }: { path: string }) => <span>{path}</span> }));
vi.mock('./TicketDetail', () => ({
  TicketDetail: ({
    title,
    ticket,
    gameId,
    onConversation,
  }: {
    title: string;
    ticket: string;
    gameId: string;
    onConversation?(): void;
  }) => (
    <div>
      Detail: {title} {gameId}/{ticket}
      {onConversation && (
        <button type="button" onClick={onConversation}>
          Conversation
        </button>
      )}
    </div>
  ),
}));
const openConversation = vi.hoisted(() => vi.fn());
vi.mock('../build-chat/conversation', () => ({ openConversation }));
vi.mock('./TicketConversation', () => ({
  TicketConversation: ({ ticket }: { ticket: { title: string } }) => <div>Conversation: {ticket.title}</div>,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('build tracker', () => {
  it('reopens an existing bug conversation from game activity', async () => {
    openConversation.mockClear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ conversations: [{ id: 'c_1', kind: 'repair', branchId: 'main', phase: 'released' }] }),
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <BuildPanel id="builds" gameId="game" creatorId="creator" workers={[]} />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Bug report' }, { timeout: 15_000 }));
    expect(screen.getByRole('progressbar', { name: 'Bug report progress' })).toHaveAttribute(
      'aria-valuetext',
      'Progress unavailable',
    );
    expect(openConversation).toHaveBeenCalledWith('c_1', { gameId: 'game', branchId: 'main', title: 'Bug report' });
  });
  it('resumes a held conversation before opening it from activity', async () => {
    openConversation.mockClear();
    const request = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/resume')
        ? Response.json({})
        : Response.json({ conversations: [{ id: 'c_1', kind: 'edit', branchId: 'main', phase: 'held' }] }),
    );
    vi.stubGlobal('fetch', request);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <BuildPanel id="builds" gameId="game" creatorId="creator" workers={[]} />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Editor chat' }, { timeout: 15_000 }));
    await waitFor(() =>
      expect(openConversation).toHaveBeenCalledWith('c_1', { gameId: 'game', branchId: 'main', title: 'Editor chat' }),
    );
    expect(request).toHaveBeenCalledWith(
      '/api/v1/games/game/conversations/c_1/resume',
      expect.objectContaining({ method: 'POST' }),
    );
  });
  it('opens the build order for a selected game', () => {
    render(<BuildPanel id="builds" gameId="game" workers={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Build order' }));
    expect(screen.getByText('Build order screen')).toBeVisible();
  });
  it('lists live progress without guessing an ETA and shows waiting states instead of a full bar', () => {
    render(
      <BuildPanel
        id="builds"
        workers={[
          { ticket: '1', title: 'Forest backdrop', percent: 40, etaSeconds: null, phase: 'work' },
          { ticket: '2', title: 'Boss attack', percent: 100, etaSeconds: null, state: 'ci-wait' },
        ]}
      />,
    );
    expect(screen.getByText('Forest backdrop')).toBeVisible();
    expect(screen.getByText('40%')).toBeVisible();
    expect(screen.getByText('Waiting for checks')).toBeVisible();
    expect(screen.queryByText('100%')).toBeNull();
    expect(screen.queryByText(/left/)).toBeNull();
    const rows = within(screen.getByRole('region', { name: 'Activity' })).getAllByRole('listitem');
    for (const file of readdirSync('src/features/worker-builds').filter(
      (name) => /\.tsx?$/.test(name) && !name.includes('.test.'),
    )) {
      expect(readFileSync(join('src/features/worker-builds', file), 'utf8')).not.toMatch(
        /\b(?:demo|fixture)[a-z0-9_]*/i,
      );
    }
    expect(rows.map((row) => row.querySelector('strong')?.textContent).filter(Boolean)).toEqual([
      'Forest backdrop',
      'Boss attack',
    ]);
  });
  it('opens the completed list', () => {
    const past = [
      {
        gameId: 'g',
        ticket: '2',
        title: 'Newer',
        outcome: 'Completed',
        closedAt: '2026-02-01',
        url: 'https://github.com/owner/game/issues/2',
      },
      {
        gameId: 'g',
        ticket: '1',
        title: 'Older',
        outcome: 'Cancelled',
        closedAt: '2026-01-01',
        url: 'https://github.com/owner/game/issues/1',
      },
    ];
    render(<BuildPanel id="builds" workers={[]} past={past} />);
    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    const dialog = screen.getByRole('dialog', { name: 'Completed' });
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Newer · Completed', 'Older · Cancelled']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Newer · Completed' }));
    expect(screen.getByText('Detail: Newer g/2')).toBeVisible();
  });
  // From a detail, Conversation goes to the job's build chat when a job filed the ticket, else to the ticket's own
  // creator-visible discussion: an Executor-filed running ticket has no job but must still open a chat (#1110).
  it('hands a detail over to the right conversation', () => {
    const past = {
      gameId: 'g',
      ticket: '7',
      title: 'Closed',
      outcome: 'Completed',
      closedAt: '2026-02-01',
      url: 'https://github.com/owner/game/issues/7',
    };
    const job = { id: 'j_1', gameId: 'g', aiurIssueNumber: 7 } as unknown as Job;
    const openPast = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
      fireEvent.click(screen.getByRole('button', { name: 'Closed · Completed' }));
      fireEvent.click(screen.getByRole('button', { name: 'Conversation' }));
    };
    render(<BuildPanel id="builds" workers={[]} past={[past]} jobs={[job]} />);
    openPast();
    expect(openConversation).toHaveBeenCalledWith('j_1');
    cleanup();
    render(<BuildPanel id="builds" workers={[]} past={[past]} />);
    openPast();
    expect(screen.getByText('Conversation: Closed')).toBeVisible();
    cleanup();
    render(<BuildPanel id="builds" workers={[{ ticket: 'g:12', title: 'Running', percent: 5, etaSeconds: null }]} />);
    fireEvent.click(screen.getByRole('button', { name: /Running/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Detail: Running g/12')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Conversation' }));
    expect(screen.getByText('Conversation: Running')).toBeVisible();
  });

  it('opens progress for a worker without a game identifier', () => {
    render(<BuildPanel id="builds" workers={[{ ticket: '12', title: 'Orphan', percent: 5, etaSeconds: null }]} />);
    fireEvent.click(screen.getByRole('button', { name: /Orphan/ }));
    expect(screen.getByText('5% complete')).toBeVisible();
  });

  // A running build opens the same detail as a finished one (#873); its row carries the game it belongs to.
  it('opens a running build’s detail from its row', () => {
    render(
      <BuildPanel
        id="builds"
        workers={[{ ticket: 'g_1:12', title: 'Forest backdrop', percent: 40, etaSeconds: null }]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Forest backdrop/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByText('Detail: Forest backdrop g_1/12')).toBeVisible();
  });
});

it('shows the store link, description and private screenshot in the existing updates panel', () => {
  setUpdateOwner('asset-owner');
  pushUpdate('New version: KayKit — 7 → 8', undefined, {
    noticeId: 'n_example',
    text: 'New models',
    storeUrl: 'https://example.test/product',
  });
  render(<BuildPanel id="builds" workers={[]} creatorId="asset-owner" />);
  expect(screen.getByText('New models')).toBeVisible();
  expect(screen.getByRole('link', { name: 'View update' })).toHaveAttribute('href', 'https://example.test/product');
  expect(screen.getByRole('img', { name: 'Store page' })).toHaveAttribute(
    'src',
    '/api/v1/asset-updates/n_example/screenshot',
  );
  setUpdateOwner(undefined);
});
