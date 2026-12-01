import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { GameSettings } from './GameSettings';
import type { GameSummary } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const game: GameSummary = {
  id: 'g1',
  title: 'Blobs',
  familyId: 'f',
  ownerId: 'o',
  repo: null,
  createdAt: '',
  canManageAccess: true,
  // The games list sends the live version in stats and no release pointer.
  stats: { version: '14.0.0' },
};

// Kevin, 2026-11-29: the cog holds what the four owner tiles held, with Publish inside Versions.
it('opens Versions, Activity and Access from the cog sheet, each with its current state', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ users: [{}, {}, {}, {}] }), { headers: { 'content-type': 'application/json' } }),
    ),
  );
  const actions = { onVersions: vi.fn(), onActivity: vi.fn(), onAccess: vi.fn(), onClose: vi.fn() };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <GameSettings
        game={game}
        job={{ id: 'j', gameId: 'g1', kind: 'feature', state: 'running', friendlyState: 'Building' }}
        {...actions}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByRole('dialog', { name: 'Blobs' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Publish/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Versions/ })).toHaveTextContent('v14.0.0 live');
  expect(screen.getByRole('button', { name: /Activity/ })).toHaveTextContent('Building');
  expect(await screen.findByText('4 people')).toBeVisible();
  for (const [name, callback] of [
    ['Versions', actions.onVersions],
    ['Activity', actions.onActivity],
    ['Access', actions.onAccess],
    ['Close', actions.onClose],
  ] as const) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
    expect(callback).toHaveBeenCalledOnce();
  }
});

// An admin may release another creator's coming-soon game but not manage its people.
it('leaves Access out of the sheet for someone who can only release the game', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GameSettings
        game={{ ...game, canManageAccess: false, canManageRelease: true }}
        onVersions={vi.fn()}
        onActivity={vi.fn()}
        onAccess={vi.fn()}
        onClose={vi.fn()}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByRole('button', { name: /^Versions/ })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Access/ })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
