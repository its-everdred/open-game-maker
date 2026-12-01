import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdjustAssetGrid } from './AdjustAssetGrid';

afterEach(() => vi.unstubAllGlobals());

it('coalesces competing pagination triggers while the next page is pending', async () => {
  let notify!: IntersectionObserverCallback;
  class Observer {
    constructor(callback: IntersectionObserverCallback) {
      notify = callback;
    }
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  let finish!: (response: Response) => void;
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ assets: [], nextCursor: 'next' }))
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
  vi.stubGlobal('fetch', fetcher);
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustAssetGrid
        filters={{ kind: 'model', allowAiGenerated: true }}
        choices={{}}
        onChoice={() => {}}
        onPreview={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText('No matching assets.');
  await waitFor(() => expect(typeof notify).toBe('function'));
  act(() => {
    fireEvent.scroll(container.querySelector('.adjust-assets')!);
    notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await act(async () => finish(Response.json({ assets: [], nextCursor: null })));
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('offers individual in-game assets and reports want, avoid and preview actions', async () => {
  const asset = {
    id: 'hero',
    title: 'Hero',
    kind: 'sprite',
    pack: { id: 'p', title: 'Pack' },
    license: 'CC0',
    rights: { uses: ['in-game', 'vision-input'], attribution: null },
    aiGenerated: false,
    previews: {},
    usedIn: [{ game: 'one' }, { game: 'one' }, { game: 'two' }],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json({
        assets: [asset, { ...asset, id: 'group', title: 'Group', cardType: 'collection' }],
        nextCursor: null,
      }),
    ),
  );
  const choose = vi.fn();
  const preview = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustAssetGrid
        filters={{ kind: 'sprite', allowAiGenerated: false }}
        choices={{ hero: 'want' }}
        onChoice={choose}
        onPreview={preview}
      />
    </QueryClientProvider>,
  );
  expect(await screen.findByLabelText('Used in 2 games')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Group/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Want Hero' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: "Don't want Hero" }));
  expect(choose).toHaveBeenCalledWith('hero', 'avoid', asset);
  fireEvent.click(screen.getByRole('button', { name: 'Hero, Pack' }));
  expect(preview).toHaveBeenCalledWith(asset);
});

it('reports a repeated cursor instead of requesting the same page indefinitely', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ assets: [], nextCursor: 'repeat' }))
    .mockResolvedValueOnce(Response.json({ assets: [], nextCursor: 'repeat' }));
  vi.stubGlobal('fetch', fetcher);
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustAssetGrid
        filters={{ kind: 'model', allowAiGenerated: true }}
        choices={{}}
        onChoice={() => {}}
        onPreview={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText('No matching assets.');
  fireEvent.scroll(container.querySelector('.adjust-assets')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('The catalogue changed.');
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('restarts once when the catalogue invalidates the paging cursor', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ assets: [], nextCursor: 'old' }))
    .mockResolvedValueOnce(new Response('', { status: 409 }))
    .mockResolvedValueOnce(Response.json({ assets: [], nextCursor: null }));
  vi.stubGlobal('fetch', fetcher);
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustAssetGrid
        filters={{ kind: 'model', allowAiGenerated: true }}
        choices={{}}
        onChoice={() => {}}
        onPreview={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText('No matching assets.');
  fireEvent.scroll(container.querySelector('.adjust-assets')!);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  expect(fetcher.mock.calls[2]?.[0]).not.toContain('cursor=');
});

it('browses sheets and tiles after sprites in the Sprites tab', async () => {
  const fetcher = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ assets: [], nextCursor: null })));
  vi.stubGlobal('fetch', fetcher);
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdjustAssetGrid
        filters={{ kind: 'sprite', allowAiGenerated: true }}
        choices={{}}
        onChoice={() => {}}
        onPreview={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText('No matching assets.');
  fireEvent.scroll(container.querySelector('.adjust-assets')!);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await waitFor(
    () => {
      fireEvent.scroll(container.querySelector('.adjust-assets')!);
      expect(fetcher).toHaveBeenCalledTimes(3);
    },
    { timeout: 10_000 },
  );
  expect(fetcher.mock.calls.map(([url]) => new URL(url, 'https://example.invalid').searchParams.get('kind'))).toEqual([
    'sprite',
    'sheet',
    'tile',
  ]);
});
