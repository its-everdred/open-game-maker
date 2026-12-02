import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { GameMenuProvider } from '../../../app/GameMenu';
import { AllowlistScreen } from './AllowlistScreen';

afterEach(() => vi.unstubAllGlobals());

it('selects a catalogue asset and commits it to the game allowlist', async () => {
  let finishPost!: (response: Response) => void;
  const postResponse = new Promise<Response>((resolve) => {
    finishPost = resolve;
  });
  const asset = {
    id: 'asset-a',
    title: 'Knight',
    kind: 'sprite',
    style: 'pixel',
    pack: { id: 'pack', title: 'Pack' },
    license: 'CC0-1.0',
    rights: { uses: ['in-game', 'style-reference'], attribution: null },
    aiGenerated: true,
    previews: {},
    usedIn: [],
  };
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'POST') return postResponse;
    if (url.endsWith('/editor/library')) return Response.json({ set: 'pixel-set' });
    if (url === '/api/catalog/style-families') return Response.json([{ id: 'pixel', sets: [{ id: 'pixel-set' }] }]);
    if (url.startsWith('/api/catalog/assets')) {
      const nextPage = url.includes('cursor=next');
      return Response.json({
        assets: nextPage ? [asset] : [{ ...asset, id: 'collection', title: 'Collection', cardType: 'collection' }],
        nextCursor: nextPage ? null : 'next',
        facets: { license: {} },
      });
    }
    if (url.endsWith('/assets/allowlist')) return Response.json({ assets: [] });
    if (url.endsWith('/games/game'))
      return Response.json({ id: 'game', title: 'Sample', allowAiGeneratedAssets: false });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GameMenuProvider>
        <MemoryRouter initialEntries={['/g/game/assets?add=1']}>
          <Routes>
            <Route path="/g/:gameId/assets" element={<AllowlistScreen />} />
          </Routes>
        </MemoryRouter>
      </GameMenuProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Knight, Pack' }, { timeout: 30_000 }));
  expect(screen.queryByRole('button', { name: 'Collection, Pack' })).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/api/catalog/assets'))
      .every((url) => !url.includes('aiGenerated')),
  ).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add from the catalogue' }));
  expect(await screen.findByRole('button', { name: 'Add 0 to Sample' })).toBeDisabled();
  fireEvent.click(await screen.findByRole('button', { name: 'Knight, Pack' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add 1 to Sample' }));
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Knight, Pack' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  });
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/games/game/assets/allowlist',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ ids: ['asset-a'] }) }),
    ),
  );
  finishPost(Response.json({ ok: true, sha: 'commit' }));
});

it('shows allowed sprite sheets under the Sprites tab', async () => {
  const asset = {
    id: 'sheet-a',
    title: 'Sheet',
    kind: 'sheet',
    pack: { id: 'pack', title: 'Pack' },
    license: 'CC0-1.0',
    rights: { uses: ['in-game', 'style-reference'], attribution: null },
    aiGenerated: false,
    previews: {},
    usedIn: [],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/assets/allowlist')) return Response.json({ assets: [{ id: asset.id, asset }] });
      if (url.endsWith('/games/game')) return Response.json({ id: 'game', title: 'Sample' });
      return new Response(null, { status: 404 });
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GameMenuProvider>
        <MemoryRouter initialEntries={['/g/game/assets']}>
          <Routes>
            <Route path="/g/:gameId/assets" element={<AllowlistScreen />} />
          </Routes>
        </MemoryRouter>
      </GameMenuProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('button', { name: 'Sheet, Pack' }, { timeout: 30_000 })).toBeVisible();
});
