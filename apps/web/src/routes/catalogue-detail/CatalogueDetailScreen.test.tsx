import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { CatalogueDetailScreen } from './CatalogueDetailScreen';

vi.mock('../../components/glass', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/glass')>();
  return {
    ...actual,
    ModelPreview: ({ source }: { source: string }) => <div>Model source: {source}</div>,
    AudioPreview: ({ tracks }: { tracks: { title: string }[] }) => (
      <div>Tracks: {tracks.map((t) => t.title).join(', ')}</div>
    ),
    SheetPreview: ({ frameIndices }: { frameIndices: number[] }) => <div>Frames: {frameIndices.join(', ')}</div>,
  };
});

afterEach(() => vi.unstubAllGlobals());
const item = (id: string, kind: string) => ({
  id,
  title: id,
  kind,
  pack: { id: 'pack', title: 'Pack' },
  license: 'CC0',
  rights: { uses: ['in-game', 'style-reference'], attribution: null },
  aiGenerated: false,
  usedIn: [],
  previews: { source: `/api/catalog/assets/${id}/media/source` },
  clips: [],
});
function mount(id: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/all/catalogue/asset/${id}`]}>
        <Routes>
          <Route path="/all/catalogue/asset/:assetId" element={<CatalogueDetailScreen />} />
          <Route path="/all/catalogue" element={<p>Catalogue home</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('loads an authenticated model detail and returns to the catalogue', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(item('ship', 'model'))));
  vi.stubGlobal('fetch', fetchMock);
  mount('ship');
  expect(await screen.findByText('Model source: /api/catalog/assets/ship/media/source')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/catalog/assets/ship',
    expect.objectContaining({ credentials: 'include' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('Catalogue home')).toBeInTheDocument();
});

it('preserves a catalogue id containing slashes when requesting its detail', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(item('pack/sword', 'model'))));
  vi.stubGlobal('fetch', fetchMock);
  mount('pack%2Fsword');
  await screen.findByText('pack/sword');
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/catalog/assets/pack%2Fsword',
    expect.objectContaining({ credentials: 'include' }),
  );
});

it('compares audio with another accessible catalogue track', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes('?')
              ? { assets: [item('first', 'music'), item('second', 'music')], facets: {}, nextCursor: null }
              : item('first', 'music'),
          ),
        ),
    ),
  );
  mount('first');
  expect(await screen.findByText('Tracks: first, second')).toBeInTheDocument();
});

it('does not use external media references', async () => {
  const bad = item('bad', 'model');
  bad.previews.source = 'https://example.com/model.glb';
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(bad))),
  );
  mount('bad');
  expect(await screen.findByText('Preview unavailable')).toBeInTheDocument();
});

it('uses indexed sprite frames when the catalogue exposes a sheet', async () => {
  const sprite = {
    ...item('sprite', 'sprite'),
    previews: { sheet: '/api/catalog/assets/sprite/media/sheet' },
    sprite: {
      sheet: { frame_w: 16, frame_h: 32, cols: 2, rows: 1 },
      animations: [{ name: 'walk', frames: [1, 0], fps: 8 }],
    },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(sprite))),
  );
  mount('sprite');
  expect(await screen.findByText('Frames: 1, 0')).toBeInTheDocument();
});
