import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { CatalogueScreen } from './CatalogueScreen';

afterEach(() => vi.unstubAllGlobals());

const base = { license: 'CC0', rights: { uses: ['in-game'], attribution: null }, aiGenerated: false, usedIn: [] };
const pack = { id: 'kenney-impact', title: 'Impact Sounds' };
const assets = [
  { ...base, id: 'kenney-impact@1', title: 'Impact Sounds', kind: 'sfx', cardType: 'collection', pack, previews: {} },
  {
    ...base,
    id: 'kenney-impact@1/thud',
    title: 'Thud',
    kind: 'sfx',
    pack,
    tags: ['impact', 'wood'],
    durationSeconds: 1.4,
    previews: { source: '/api/catalog/assets/thud/media/source' },
  },
];

function Location() {
  const location = useLocation();
  return <output>{location.search}</output>;
}

it('opens a deep-linked sfx pack expanded and plays a sound', async () => {
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('/packs')) return new Response(JSON.stringify({ packs: [pack] }));
    const inPack = url.searchParams.get('pack') === pack.id;
    const next = url.searchParams.get('cursor') === 'next';
    return Response.json({
      assets: inPack ? (next ? [{ ...assets[1], id: 'second', title: 'Clack' }] : assets) : [],
      facets: { pack: { [pack.id]: 2 } },
      nextCursor: inPack && !next ? 'next' : null,
    });
  });
  vi.stubGlobal('fetch', fetch);
  const play = vi.fn(async () => {});
  vi.stubGlobal(
    'Audio',
    class {
      src = '';
      onended = null;
      play = play;
      pause() {}
    },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/all/catalogue?kind=sfx&pack=kenney-impact']}>
        <Routes>
          <Route
            path="/all/catalogue"
            element={
              <>
                <CatalogueScreen />
                <Location />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const album = await screen.findByRole('region', { name: 'Impact Sounds' });
  expect(album).toHaveClass('ogm-glass-pane');
  expect(screen.getByRole('heading', { name: 'All sound effects' })).toBeInTheDocument();
  const playButton = await within(album).findByRole('button', { name: 'Play Thud' });
  expect(playButton).toHaveClass('ogm-glass-button');
  expect(screen.getByText('1.4 s')).toBeInTheDocument();
  expect(screen.queryAllByRole('button', { name: /Play Impact Sounds/ })).toHaveLength(0);
  fireEvent.click(playButton);
  expect(play).toHaveBeenCalledOnce();
  expect(await within(album).findByRole('button', { name: 'Pause Thud' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent(/^\?at=sfx&sub=all&open=kenney-impact$/);

  const selectAlbum = within(album).getByRole('checkbox', { name: 'Select Impact Sounds' });
  fireEvent.click(within(album).getByRole('checkbox', { name: 'Select Thud' }));
  expect(selectAlbum).toHaveAttribute('aria-checked', 'mixed');
  fireEvent.click(selectAlbum);
  const deselect = await within(album).findByRole('checkbox', { name: 'Deselect Impact Sounds' });
  expect(deselect).toBeChecked();
  expect(screen.getByLabelText('2 selected')).toBeVisible();
  expect(
    fetch.mock.calls.some(
      ([input]) => input.includes('cursor=next') && input.includes('limit=100') && input.includes('view=tile'),
    ),
  ).toBe(true);
  expect(screen.queryByRole('button', { name: /Thumbs up/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Selected sound details' }));
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clack' })).toBeVisible();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  fireEvent.click(deselect);
  expect(screen.queryByRole('group', { name: 'Selected sounds' })).not.toBeInTheDocument();
}, 60_000);

it('keeps row changes and Clear effective while more album tracks load and refreshes an expired cursor', async () => {
  let resolveBulk: ((response: Response) => void) | undefined;
  let refreshes = 0;
  let expired = false;
  const second = { ...assets[1], id: 'second', title: 'Clack' };
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('/packs')) return Response.json({ packs: [pack] });
    const inPack = url.searchParams.get('pack') === pack.id;
    if (!inPack) return Response.json({ assets: [], facets: { pack: { [pack.id]: 2 } }, nextCursor: null });
    const cursor = url.searchParams.get('cursor');
    if (!cursor) {
      refreshes++;
      return Response.json({ assets, facets: {}, nextCursor: refreshes === 1 ? 'old' : 'fresh' });
    }
    if (!resolveBulk && cursor === 'old' && !expired) {
      return new Promise<Response>((resolve) => {
        resolveBulk = resolve;
      });
    }
    if (cursor === 'old') {
      expired = true;
      return Response.json({ error: 'cursor_expired' }, { status: 409 });
    }
    return Response.json({ assets: [second], facets: {}, nextCursor: null });
  });
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/all/catalogue?at=sfx&sub=all']}>
        <CatalogueScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  const track = await screen.findByRole('checkbox', { name: 'Select Thud' });
  const album = screen.getByRole('checkbox', { name: 'Select Impact Sounds' });
  fireEvent.click(track);
  fireEvent.click(album);
  await waitFor(() => expect(resolveBulk).toBeTypeOf('function'));
  fireEvent.click(track);
  await act(async () => {
    resolveBulk!(Response.json({ assets: [second], facets: {}, nextCursor: null }));
  });
  expect(screen.queryByRole('group', { name: 'Selected sounds' })).not.toBeInTheDocument();
  expect(album).not.toBeChecked();

  resolveBulk = undefined;
  fireEvent.click(track);
  fireEvent.click(album);
  await waitFor(() => expect(resolveBulk).toBeTypeOf('function'));
  fireEvent.click(screen.getByRole('button', { name: 'Clear the selection' }));
  await act(async () => {
    resolveBulk!(Response.json({ assets: [second], facets: {}, nextCursor: null }));
  });
  expect(screen.queryByRole('group', { name: 'Selected sounds' })).not.toBeInTheDocument();
  expect(album).not.toBeChecked();

  fireEvent.click(album);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not select this album');
  await waitFor(() => expect(refreshes).toBe(2));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Impact Sounds' }));
  expect(await screen.findByLabelText('2 selected')).toBeVisible();
  expect(fetch.mock.calls.some(([path]) => path.includes('cursor=fresh'))).toBe(true);
});

it('loads uncached peaks only when a track reaches the browser viewport', async () => {
  const entries = new Map<Element, IntersectionObserverCallback>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(element: Element) {
        entries.set(element, this.callback);
      }
      disconnect() {}
    },
  );
  const waveform = {
    source: '/api/catalog/assets/thud/media/source',
    url: '/api/catalog/assets/thud/waveform',
  };
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('/packs')) return Response.json({ packs: [pack] });
    if (url.pathname.endsWith('/waveform')) return Response.json({ peaks: [0.8, 0.3] });
    return Response.json({
      assets: url.searchParams.get('pack') ? [{ ...assets[1], waveform }] : [],
      facets: { pack: { [pack.id]: 1 } },
      nextCursor: null,
    });
  });
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/all/catalogue?at=sfx&sub=all']}>
        <CatalogueScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('button', { name: 'Play Thud' });
  expect(fetch.mock.calls.some(([path]) => path === waveform.url)).toBe(false);
  const [row, enter] = [...entries.entries()].find(([element]) => element.classList.contains('ogm-sound-track'))!;
  await act(async () => {
    enter([{ isIntersecting: true, target: row } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(waveform.url, expect.anything()));
});
