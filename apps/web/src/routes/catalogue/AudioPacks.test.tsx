import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { duration } from './AudioPacks';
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
    return new Response(
      JSON.stringify({ assets: inPack ? assets : [], facets: { pack: { [pack.id]: 1 } }, nextCursor: null }),
    );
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
  const head = await screen.findByRole('button', { name: /Impact Sounds/, expanded: true }, { timeout: 30_000 });
  expect(head).toHaveAttribute('aria-expanded', 'true');
  // Core #2423: the pack row, its card and the play circle come from the UI library.
  expect(head).toHaveClass('ogm-glass-menu-item', 'audio-pack-head');
  expect(head.closest('.audio-pack')).toHaveClass('ogm-glass-pane');
  expect(screen.getByRole('heading', { name: 'All sound effects' })).toBeInTheDocument();
  const playButton = await screen.findByRole('button', { name: 'Play Thud' });
  expect(playButton).toHaveClass('ogm-glass-orb', 'audio-track-play');
  expect(screen.getByText('0:01')).toBeInTheDocument();
  expect(screen.getByText('wood')).toBeInTheDocument();
  expect(screen.queryAllByRole('button', { name: /Play Impact Sounds/ })).toHaveLength(0);
  fireEvent.click(playButton);
  expect(play).toHaveBeenCalledOnce();
  expect(await screen.findByRole('button', { name: 'Pause Thud' })).toBeInTheDocument();
  fireEvent.click(head);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^\?at=sfx&sub=all$/));
}, 60_000);

it('formats durations', () => {
  expect(duration(undefined)).toBe('');
  expect(duration(0.2)).toBe('0:01');
  expect(duration(125)).toBe('2:05');
});
