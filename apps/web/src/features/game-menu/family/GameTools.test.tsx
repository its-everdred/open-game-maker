import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { CogTools, type ToolGame } from './GameTools';

vi.mock('../../worker-builds/useWorkers', () => ({
  useWorkers: () => ({
    workers: [
      { ticket: 'g1:41', title: 'Forest road', percent: 55, etaSeconds: null, state: 'in-progress' },
      { ticket: 'g1:16', title: 'UI kit', percent: null, etaSeconds: null, state: 'human-review' },
    ],
    loading: false,
    error: false,
  }),
}));
vi.mock('../../build-chat/jobs', () => ({ useMyJobs: () => ({ jobs: [] }), isTerminal: () => false }));
vi.mock('../../../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'owner' } } }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const users = [
  { email: 'player@example.test', name: 'Player', userId: 'player', role: 'player', access: 'hide' },
  { email: 'editor@example.test', name: 'Editor', userId: 'editor', role: 'maker', access: 'play' },
  { email: 'owner@example.test', name: 'Owner', userId: 'owner', role: 'maker', access: 'edit' },
];

function renderCog(game: Partial<ToolGame> = {}) {
  const fetcher = vi.fn(
    async (url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify(init?.method === 'PUT' ? {} : url.includes('/access') ? { users } : { releases: [] }),
        {
          headers: { 'content-type': 'application/json' },
        },
      ),
  );
  vi.stubGlobal('fetch', fetcher);
  const onEscape = vi.fn();
  let path = '';
  function Where() {
    path = useLocation().pathname;
    return null;
  }
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/all']}>
        <CogTools game={{ id: 'g1', ownerId: 'owner', canManageAccess: true, ...game }} onEscape={onEscape} />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { fetcher, onEscape, path: () => path };
}

// Ticket 2155: Activity used to launch the game and Versions left the list; both now expand where the cog is.
it('opens Activity and Versions in place, with Back and Escape returning', () => {
  const { onEscape, path } = renderCog();
  fireEvent.click(screen.getByRole('button', { name: /^Activity/ }));
  expect(screen.getByRole('button', { name: /Forest road/ })).toHaveTextContent('Working');
  expect(screen.getByRole('button', { name: /UI kit/ })).toHaveTextContent('Needs you');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  fireEvent.click(screen.getByRole('button', { name: /^Versions/ }));
  expect(screen.getByRole('heading', { name: 'Versions' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Publish' })).toHaveAttribute('href', '/g/g1/releases?action=publish');
  expect(screen.getByRole('link', { name: 'All versions' })).toHaveAttribute('href', '/g/g1/versions');
  fireEvent.keyDown(screen.getByRole('button', { name: 'Back' }), { key: 'Escape' });
  expect(onEscape).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole('button', { name: /^Versions/ }), { key: 'Escape' });
  expect(onEscape).toHaveBeenCalledOnce();
  expect(path()).toBe('/all');
});

it('changes someone’s access in place and keeps Edit off for players', async () => {
  const { fetcher } = renderCog();
  fireEvent.click(screen.getByRole('button', { name: /^Access/ }));
  const editor = await screen.findByRole('group', { name: 'Editor access' });
  expect(screen.queryByRole('group', { name: 'Owner access' })).toBeNull();
  expect(
    within(screen.getByRole('group', { name: 'Player access' })).getByRole('button', { name: 'Edit' }),
  ).toBeDisabled();
  fireEvent.click(within(editor).getByRole('button', { name: 'Edit' }));
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/games/g1/access/editor%40example.test',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ access: 'edit' }) }),
    ),
  );
});

// An admin may release another creator's coming-soon game but not manage its people.
it('leaves Access out for someone who can only release the game', () => {
  const { fetcher } = renderCog({ canManageAccess: false });
  expect(screen.getByRole('button', { name: /^Versions/ })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Access/ })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
