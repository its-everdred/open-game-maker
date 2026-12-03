import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogueScreen, assetLicence } from './CatalogueScreen';
import type { Asset } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('catalogue screen', () => {
  it('shows a loading state while the catalogue request is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CatalogueScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading assets');
  });
  it('applies search and kind from a catalogue link', async () => {
    const requests: URL[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        requests.push(new URL(input, 'http://localhost'));
        return new Response(JSON.stringify({ assets: [], facets: {}, packs: [], nextCursor: null }));
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/all/catalogue?kind=music&q=dungeon']}>
          <CatalogueScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('textbox', { name: 'Search the catalogue' })).toHaveValue('dungeon');
    await waitFor(() =>
      expect(
        requests.some((url) => url.searchParams.get('kind') === 'music' && url.searchParams.get('q') === 'dungeon'),
      ).toBe(true),
    );
  }, 60_000);
  it('refreshes facets as well as results when retrying a filtered link', async () => {
    let facets = 0;
    let results = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const url = new URL(input, 'http://localhost');
        if (url.pathname.endsWith('/packs')) return new Response(JSON.stringify({ packs: [] }));
        const count = url.searchParams.has('kind') ? ++results : ++facets;
        return count === 1
          ? new Response('{}', { status: 503 })
          : new Response(JSON.stringify({ assets: [], facets: {}, nextCursor: null }));
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/all/catalogue?kind=music']}>
          <CatalogueScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }, { timeout: 30_000 }));
    await waitFor(() => {
      expect(facets).toBe(2);
      expect(results).toBe(2);
    });
  }, 60_000);
  it('carries the selected game rig into an asset detail', async () => {
    const asset = {
      id: 'motion',
      title: 'Motion',
      kind: 'animation',
      pack: { id: 'pack', title: 'Pack' },
      license: 'CC0',
      rights: { uses: ['in-game'], attribution: null },
      aiGenerated: false,
      usedIn: [],
      previews: {},
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ assets: [asset], facets: {}, nextCursor: null, packs: [] }))),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function Destination() {
      return <p>{useLocation().search}</p>;
    }
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/all/catalogue?rig=hero%2Fknight']}>
          <Routes>
            <Route path="/all/catalogue" element={<CatalogueScreen />} />
            <Route path="/all/catalogue/asset/:assetId" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Motion, Pack' }, { timeout: 30_000 }));
    expect(screen.getByText('?rig=hero%2Fknight')).toBeInTheDocument();
  }, 60_000);
  it('opens the selected asset detail', async () => {
    const asset = {
      id: 'pack/sword',
      title: 'Sword',
      kind: 'model',
      pack: { id: 'pack', title: 'Pack' },
      license: 'CC0',
      rights: { uses: ['in-game', 'style-reference'], attribution: null },
      aiGenerated: false,
      usedIn: [],
      previews: {},
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ assets: [asset], facets: {}, nextCursor: null, packs: [] }))),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/all/catalogue']}>
          <Routes>
            <Route path="/all/catalogue" element={<CatalogueScreen />} />
            <Route path="/all/catalogue/asset/:assetId" element={<p>Asset detail</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Sword, Pack' }, { timeout: 30_000 }));
    expect(screen.getByText('Asset detail')).toBeInTheDocument();
  }, 60_000);
  it('allows retry when the first page cannot load', async () => {
    let requests = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (new URL(input, 'http://localhost').pathname.endsWith('/packs'))
          return new Response(JSON.stringify({ packs: [] }));
        requests++;
        return requests === 1
          ? new Response('{}', { status: 500 })
          : new Response(JSON.stringify({ assets: [], facets: {}, nextCursor: null }));
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CatalogueScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }, { timeout: 30_000 }));
    await screen.findByText('No assets found.', {}, { timeout: 30_000 });
    expect(requests).toBe(2);
  }, 60_000);

  it('requests matching kind and facet values when the user filters', async () => {
    const requests: URL[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const url = new URL(input, 'http://localhost');
        requests.push(url);
        return new Response(
          JSON.stringify({ assets: [], facets: { style: { 'low poly': 2 }, pack: {}, license: {} }, nextCursor: null }),
          { headers: { 'content-type': 'application/json' } },
        );
      }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CatalogueScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole('option', { name: 'low poly' }, { timeout: 30_000 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search the catalogue' }), { target: { value: 'sword' } });
    fireEvent.click(screen.getByRole('button', { name: 'Models' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Style' }), { target: { value: 'low poly' } });
    await waitFor(() =>
      expect(
        requests.some(
          (url) =>
            url.searchParams.get('q') === 'sword' &&
            url.searchParams.get('kind') === 'model' &&
            url.searchParams.get('style') === 'low poly' &&
            url.searchParams.get('use') === 'all',
        ),
      ).toBe(true),
    );
  }, 60_000);
});

describe('licence display', () => {
  it('shows NoAI for restricted style reference and CC0 for unrestricted CC0 assets', () => {
    const base = { license: 'CC0-1.0', rights: { uses: ['in-game', 'style-reference'], attribution: null } } as Asset;
    expect(assetLicence(base)).toBe('CC0');
    expect(assetLicence({ ...base, rights: { uses: [], attribution: null } })).toBe('Restricted');
    expect(assetLicence({ ...base, rights: { uses: ['vision-input'], attribution: null } })).toBe('Reference');
    expect(
      assetLicence({
        ...base,
        license: 'LicenseRef-Proprietary',
        rights: { uses: ['in-game'], attribution: null },
      }),
    ).toBe('NoAI');
    expect(assetLicence({ ...base, rights: { uses: ['in-game', 'vision-input'], attribution: null } })).toBe('CC0');
  });
});

it('groups adjacent results by pack without changing the API order', async () => {
  const asset = (id: string, pack: string) => ({
    id,
    title: id,
    kind: 'model',
    pack: { id: pack, title: pack },
    license: 'CC0-1.0',
    rights: { uses: ['in-game', 'style-reference'], attribution: null },
    aiGenerated: false,
    usedIn: [],
    previews: {},
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            assets: [asset('one', 'Pack A'), asset('two', 'Pack B'), asset('three', 'Pack A')],
            facets: {},
            nextCursor: null,
          }),
          { headers: { 'content-type': 'application/json' } },
        ),
    ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CatalogueScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('button', { name: 'one, Pack A' }, { timeout: 30_000 });
  const groups = screen.getAllByRole('group').filter((group) => group.getAttribute('aria-label')?.startsWith('Pack'));
  expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Pack A', 'Pack B', 'Pack A']);
}, 60_000);

it('stops automatic pagination after a failed page and retries only on request', async () => {
  let intersect: IntersectionObserverCallback | undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = callback;
      }
      observe() {}
      disconnect() {
        intersect = undefined;
      }
    },
  );
  let pages = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = new URL(input, 'http://localhost');
      if (url.pathname.endsWith('/packs')) return new Response(JSON.stringify({ packs: [] }));
      if (url.searchParams.has('cursor')) {
        pages++;
        if (pages === 1) return new Response('{}', { status: 500 });
        return new Response(JSON.stringify({ assets: [], facets: {}, nextCursor: null }));
      }
      return new Response(JSON.stringify({ assets: [], facets: {}, nextCursor: 'next' }));
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CatalogueScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(intersect).toBeDefined());
  intersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  const retry = await screen.findByRole('button', { name: 'Retry' }, { timeout: 30_000 });
  expect(intersect).toBeUndefined();
  expect(pages).toBe(1);
  fireEvent.click(retry);
  await waitFor(() => expect(pages).toBe(2));
}, 60_000);

it('refreshes a cached first page once when its cursor expires', async () => {
  let intersect: IntersectionObserverCallback | undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = callback;
      }
      observe() {}
      disconnect() {
        intersect = undefined;
      }
    },
  );
  let firstPages = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = new URL(input, 'http://localhost');
      if (url.pathname.endsWith('/packs')) return new Response(JSON.stringify({ packs: [] }));
      if (url.searchParams.has('cursor')) return new Response('{}', { status: 409 });
      firstPages++;
      return new Response(JSON.stringify({ assets: [], facets: {}, nextCursor: `cursor-${firstPages}` }));
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CatalogueScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(intersect).toBeDefined());
  intersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  await waitFor(() => expect(firstPages).toBe(2));
  await waitFor(() => expect(intersect).toBeDefined());
  intersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  await screen.findByRole('button', { name: 'Retry' }, { timeout: 30_000 });
  expect(firstPages).toBe(2);
}, 60_000);
