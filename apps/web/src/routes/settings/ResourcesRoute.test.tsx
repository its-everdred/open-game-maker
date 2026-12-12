import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { ResourcesRoute } from './ResourcesRoute';
import { GAMES_RESOURCES_PATH, SETTINGS_RESOURCES_PATH } from './resources-location';
import { SettingsResources } from './SettingsResources';

vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: null }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mountResources(initialEntries: InitialEntry[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: 'unavailable' }, { status: 503 })),
  );
  const router = createMemoryRouter(
    [
      { path: SETTINGS_RESOURCES_PATH, element: <ResourcesRoute /> },
      { path: '/all', element: <h1>Game select</h1> },
      { path: '/settings', element: <SettingsResources /> },
    ],
    { initialEntries },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

it('returns to game select without reopening Resources on browser Back', async () => {
  const library = '/all?spotlight=game-1';
  const router = mountResources(['/settings', library]);
  await act(() => router.navigate(GAMES_RESOURCES_PATH, { state: { resourcesFrom: library } }));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(router.state.location).toMatchObject({ pathname: '/all', search: '?spotlight=game-1' });
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/settings');
});

it('returns to the existing opener when browser Forward reopens Resources', async () => {
  const library = '/all?spotlight=game-1';
  const router = mountResources(['/settings', library]);
  await act(() => router.navigate(GAMES_RESOURCES_PATH, { state: { resourcesFrom: library } }));
  await act(() => router.navigate(-1));
  await act(() => router.navigate(1));
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(router.state.location).toMatchObject({ pathname: '/all', search: '?spotlight=game-1' });
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/settings');
});

it('replaces a direct Resources entry with the canonical internal fallback', async () => {
  const router = mountResources([
    '/settings',
    { pathname: SETTINGS_RESOURCES_PATH, search: '?from=games', state: { resourcesFrom: '//example.org' } },
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(router.state.location.pathname).toBe('/all');
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/settings');
});

it('returns to the Settings entry without reopening Resources on browser Back', async () => {
  const router = mountResources(['/all', '/settings']);
  fireEvent.click(screen.getByRole('link', { name: 'Resources' }));
  expect(router.state.location.pathname).toBe(SETTINGS_RESOURCES_PATH);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(router.state.location.pathname).toBe('/settings');
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/all');
});
