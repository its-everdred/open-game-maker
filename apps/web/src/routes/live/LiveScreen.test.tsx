import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import type { MountGameFrameOptions } from '../../features/editor/frame';
import { LiveScreen } from './LiveScreen';

const mounts: MountGameFrameOptions[] = [];
const frame = {
  pause: vi.fn(),
  resume: vi.fn(),
  menuResume: vi.fn(),
  dispose: vi.fn(),
  setSettings: vi.fn(),
  onEvent: vi.fn(() => () => undefined),
  onSaveLoadError: vi.fn(() => () => undefined),
};
vi.mock('../../features/editor/frame', () => ({
  mountGameFrame: (options: MountGameFrameOptions) => {
    mounts.push(options);
    return frame;
  },
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'visibilityState');
  sessionStorage.clear();
  mounts.length = 0;
  vi.clearAllMocks();
});

it('offers sign-in when live access needs fresh proof', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ error: 'fresh_sign_in_required' }, { status: 401 })),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/live/demo/12']}>
        <Routes>
          <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('link', { name: 'Sign in again' })).toBeVisible();
});
it.each([
  ['resolve', true],
  ['access', true],
] as const)(
  'shows the right message for a %s failure (coming soon: %s)',
  async (stage, comingSoon) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const resolving = String(input).includes('/live-resolve/');
        if (resolving && stage === 'access') {
          return new Response(JSON.stringify({ game: { id: 'g1' } }), {
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: comingSoon ? 'coming_soon' : 'server_error' }), {
          status: comingSoon ? 403 : 500,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/live/demo/12']}>
          <Routes>
            <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(comingSoon ? 'Coming soon' : 'The game did not load.');
    expect(mounts).toHaveLength(0);
    cleanup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'server_error' }, { status: 500 })),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/live/demo/12']}>
          <Routes>
            <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent('The game did not load.');
  },
  15000,
);

it('opens the authorized workspace generation at the linked scenario', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(
          JSON.stringify(
            String(input).includes('/live-resolve/')
              ? { game: { id: 'g1', slug: 'demo' } }
              : {
                  gameId: 'g1',
                  accessId: 'pv-token',
                  version: 'generation',
                  design: { rev: 0, doc: { entities: [] } },
                },
          ),
          { headers: { 'content-type': 'application/json' } },
        ),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/live/demo/12?scenario=yard']}>
        <Routes>
          <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(mounts).toHaveLength(1));
  expect(mounts[0]).toMatchObject({
    gameId: 'g1',
    buildId: 'pv-token',
    live: true,
    liveVersion: 'generation',
    params: { scenario: 'yard' },
  });
  act(() => mounts[0]!.onPauseRequest?.());
  expect(frame.pause).toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  await waitFor(() => expect(frame.resume).toHaveBeenCalled());
  expect(frame.menuResume).toHaveBeenCalledOnce();
  act(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy();
  act(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy();
  expect(sessionStorage.getItem('ogm.live.away.demo.12')).toBe('1');
  cleanup();
  mounts.length = 0;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/live/demo/12?scenario=yard']}>
        <Routes>
          <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(mounts).toHaveLength(1));
  expect(mounts[0]!.resumeAfterStartup?.()).toBe(false);
  expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  expect(sessionStorage.getItem('ogm.live.away.demo.12')).toBeNull();
  expect(frame.menuResume).toHaveBeenCalledOnce();
}, 15_000);

it('waits for a fresh generation instead of mounting a cached one', async () => {
  let resolveAccess!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    resolveAccess = resolve;
  });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) =>
      String(input).includes('/live-resolve/')
        ? Promise.resolve(
            new Response(JSON.stringify({ game: { id: 'g1', slug: 'demo' } }), {
              headers: { 'content-type': 'application/json' },
            }),
          )
        : pending,
    ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['live-access', 'g1', '12'], {
    gameId: 'g1',
    accessId: 'old',
    version: 'old',
    design: { rev: 0, doc: { entities: [] } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/live/demo/12?scenario=yard']}>
        <Routes>
          <Route path="/live/:slug/:ticket" element={<LiveScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(mounts).toHaveLength(0);
  act(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await act(async () =>
    resolveAccess(
      new Response(
        JSON.stringify({ gameId: 'g1', accessId: 'new', version: 'new', design: { rev: 0, doc: { entities: [] } } }),
        { headers: { 'content-type': 'application/json' } },
      ),
    ),
  );
  await waitFor(() => expect(mounts[0]).toMatchObject({ buildId: 'new', liveVersion: 'new' }));
  expect(mounts[0]!.resumeAfterStartup?.()).toBe(false);
  expect(screen.getByRole('dialog', { name: 'Paused' })).toBeTruthy();
});
