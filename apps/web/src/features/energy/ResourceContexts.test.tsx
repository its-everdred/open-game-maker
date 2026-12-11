import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { EnergyScreen, type ResourcesContext } from './EnergyScreen';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { id: 'maker' }, session: { id: 'session' } } }),
}));

const share = { mineralsPercent: 4, gasPercent: null };
const game = {
  id: 'road',
  slug: 'forest-road',
  title: 'Forest Road',
  imageUrl: '/forest-road.webp',
  canReadActivity: true,
  ...share,
  active: [{ id: 'pines', ticketIds: ['9'], title: 'Place pine trees', imageUrl: null, ...share }],
  previous: [{ id: 'bridge', ticketIds: ['8'], title: 'Build bridge', imageUrl: '/finished-bridge.webp', ...share }],
};
const readings = {
  meters: {
    minerals: { usedPercent: 62, resetsAt: '2026-12-17T09:00:00Z', period: 'Weekly', basis: 'reported' },
    gas: { usedPercent: 18, resetsAt: null, period: 'No scheduled reset', basis: 'estimate' },
  },
  attribution: {
    minerals: { basis: 'estimate', startsAt: '2026-12-10T09:00:00Z', resetsAt: '2026-12-17T09:00:00Z' },
    gas: { basis: 'unknown' },
    unassigned: { mineralsPercent: null, gasPercent: null },
  },
};
const asset = {
  kind: 'model',
  label: '3D models',
  count: 1,
  gasPercent: 9,
  items: [{ id: 'tower', label: 'Tower', gasPercent: 9 }],
};
const admin = { ...readings, assets: [asset], players: [{ id: 'player-1', name: 'Casey', games: [game], ...share }] };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderContext(context: ResourcesContext, tracker = false) {
  const requests: string[] = [];
  let unavailable = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(input instanceof Request ? input.url : String(input), window.location.origin).pathname;
      requests.push(path);
      if (path === '/api/v1/energy/resources/admin') return Response.json(admin);
      if (path === `/api/v1/games/${game.id}/workers`) {
        return Response.json({
          workers: tracker
            ? [
                { ticket: '9', title: 'Place pine trees', state: 'in-progress' },
                { ticket: '10', title: 'Tracker-only task', state: 'in-progress' },
              ]
            : [],
        });
      }
      if (path === `/api/v1/games/${game.id}/tickets/completed`) {
        return Response.json({
          tickets: tracker
            ? [
                { ticket: '8', title: 'Build bridge', outcome: 'Completed', closedAt: '2026-12-11T09:00:00Z' },
                { ticket: '11', title: 'Shipped tracker task', outcome: 'Completed', closedAt: '2026-12-11T09:00:00Z' },
                { ticket: '12', title: 'Earlier tracker task', outcome: 'Completed', closedAt: '2026-11-11T09:00:00Z' },
              ]
            : [],
        });
      }
      if (path === `/api/v1/games/${game.id}/review-rounds`) {
        return Response.json({
          rounds: tracker
            ? [
                {
                  ticket: '10',
                  media: [
                    { kind: 'still', role: 'target', url: '/reference-only.webp' },
                    { kind: 'still', url: '/tracker-work.webp' },
                  ],
                },
              ]
            : [],
        });
      }
      if (path === '/api/v1/energy/resources' || path === `/api/v1/energy/resources/games/${game.id}`) {
        if (unavailable) return Response.json({ error: 'unavailable' }, { status: 503 });
        return Response.json({ ...readings, games: [game] });
      }
      return Response.json({ error: 'not_found' }, { status: 404 });
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <EnergyScreen context={context} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return {
    requests,
    failRefresh: () => {
      unavailable = true;
      return client.invalidateQueries({ queryKey: ['resource-contexts'] });
    },
  };
}

it('keeps the shared meters visible while revealing shipped work for the editor game', async () => {
  const { requests } = renderContext({ kind: 'editor', gameId: game.id });
  expect(await screen.findByText('Place pine trees')).toBeVisible();
  const minerals = screen.getByRole('region', { name: 'Minerals' });
  expect(minerals).toHaveTextContent('Weekly');
  expect(within(minerals).getByRole('progressbar', { name: 'Minerals used' })).toHaveAttribute('aria-valuenow', '62');
  expect(screen.queryByText('Build bridge')).not.toBeInTheDocument();
  const previous = screen.getByRole('button', { name: /^Previous work/ });
  fireEvent.click(previous);
  expect(previous).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Build bridge')).toBeVisible();
  expect(document.querySelector('img[src="/finished-bridge.webp"]')).toBeVisible();
  expect(requests).toContain(`/api/v1/energy/resources/games/${game.id}`);
  expect(requests).not.toContain('/api/v1/energy/resources');
});

it('adds tracker-only work with unknown shares and deduplicates metered tasks', async () => {
  const { requests } = renderContext({ kind: 'games' }, true);
  fireEvent.click(await screen.findByRole('button', { name: /^Forest Road/ }));
  const row = await screen.findByText('Tracker-only task');
  expect(within(row.closest('li')!).getByRole('img', { name: 'Minerals: Unknown' })).toBeVisible();
  await waitFor(() => expect(document.querySelector('img[src="/tracker-work.webp"]')).toBeVisible());
  expect(document.querySelector('img[src="/reference-only.webp"]')).not.toBeInTheDocument();
  expect(screen.getAllByText('Place pine trees')).toHaveLength(1);
  expect(requests).not.toContain(`/api/v1/games/${game.id}/tickets/completed`);
  fireEvent.click(screen.getByRole('button', { name: /^Previous work/ }));
  expect(await screen.findByText('Shipped tracker task')).toBeVisible();
  expect(screen.getAllByText('Build bridge')).toHaveLength(1);
  expect(screen.queryByText('Earlier tracker task')).not.toBeInTheDocument();
});

it('shows game covers and hides the work until a game is disclosed', async () => {
  renderContext({ kind: 'games' });
  const row = await screen.findByRole('button', { name: /^Forest Road/ });
  expect(row.querySelector('img')).toHaveAttribute('src', '/forest-road.webp');
  expect(screen.queryByText('Place pine trees')).not.toBeInTheDocument();
  fireEvent.click(row);
  expect(await screen.findByText('Place pine trees')).toBeVisible();
  expect(screen.queryByText('Build bridge')).not.toBeInTheDocument();
});

it('drills into player and asset usage with the admin endpoint', async () => {
  const { requests } = renderContext({ kind: 'admin' });
  fireEvent.click(await screen.findByRole('button', { name: /^Casey/ }));
  expect(screen.getByRole('button', { name: /^Forest Road/ })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Assets' }));
  fireEvent.click(screen.getByRole('button', { name: /^3D models/ }));
  expect(screen.getByText('Tower')).toBeVisible();
  expect(requests).toContain('/api/v1/energy/resources/admin');
  expect(requests).not.toContain('/api/v1/energy/resources');
});

it('keeps expanded work and its last reading if a background refresh fails', async () => {
  const { failRefresh } = renderContext({ kind: 'editor', gameId: game.id });
  fireEvent.click(await screen.findByRole('button', { name: /^Previous work/ }));
  await act(failRefresh);
  expect(await screen.findByRole('status')).toHaveTextContent('Showing the last reading');
  expect(screen.getByText('Build bridge')).toBeVisible();
  expect(screen.getByRole('region', { name: 'Minerals' })).toHaveTextContent('62%');
});
