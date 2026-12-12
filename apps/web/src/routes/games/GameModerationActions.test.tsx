import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { GameMenuProvider } from '../../app/GameMenu';
import { clearViewAs, setViewAs } from '../../lib/api/view-as';
import { GamesScreen } from './GamesScreen';
import type { GameSummary } from './types';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { id: 'moderator' }, session: { id: 'session' } } }),
}));
vi.mock('../../features/commands-inbox/CommandsInbox', () => ({ CommandsInbox: () => null }));
vi.mock('../../lib/sound', () => ({ set: vi.fn(), getVolume: () => 1, status: () => 'on', onChange: () => () => {} }));

const game: GameSummary = {
  id: 'game',
  title: 'Moon Garden',
  ownerId: 'someone-else',
  repo: null,
  createdAt: '2026-12-10T00:00:00Z',
  canManageRelease: true,
  releaseState: 'coming_soon',
};

function openGames(
  platformRole: 'admin' | 'maintainer' | 'none',
  selectedGame = game,
  delistedGames: GameSummary[] = [],
  options: { entry?: string; jobsReady?: Promise<void>; failFirstDirectoryRequest?: boolean } = {},
) {
  let delisted = false;
  let gameRecord = selectedGame;
  let failDirectory = options.failFirstDirectoryRequest;
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path === '/api/v1/me') return Response.json({ user: { id: 'moderator' }, capability: 'creator', platformRole });
    if (path === '/api/v1/games') return Response.json({ games: delisted ? [] : [gameRecord] });
    if (path === '/api/v1/admin/games?includeDelisted=1') {
      if (failDirectory) {
        failDirectory = false;
        return new Response(null, { status: 500 });
      }
      return Response.json({ games: [...delistedGames, gameRecord] });
    }
    if (path === '/api/v1/games/game' && init?.method === 'PATCH') {
      const { releaseState } = JSON.parse(String(init.body)) as Pick<GameSummary, 'releaseState'>;
      gameRecord = { ...gameRecord, releaseState };
      return Response.json(gameRecord);
    }
    if (path.includes('/api/v1/jobs')) {
      await options.jobsReady;
      return Response.json({ jobs: [] });
    }
    if (path.endsWith('/branches')) return Response.json({ branches: [] });
    if (path.endsWith('/commands')) return Response.json({ commands: [] });
    if (path === '/api/v1/admin/games/game/delist' && init?.method === 'POST') {
      delisted = true;
      gameRecord = { ...gameRecord, delistedAt: '2026-12-12T00:00:00Z' };
      return Response.json(gameRecord);
    }
    const status = path === '/api/v1/admin/games/game/early-access' ? 204 : 200;
    return status === 204 ? new Response(null, { status }) : Response.json({});
  });
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false })),
  );
  vi.stubGlobal('scrollTo', vi.fn());
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[options.entry ?? '/all?spotlight=game']}>
        <GameMenuProvider>
          <GamesScreen />
        </GameMenuProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetcher;
}

async function openCog() {
  fireEvent.click(await screen.findByRole('button', { name: 'Moon Garden settings' }));
}

async function openSettings() {
  await openCog();
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
}

afterEach(() => {
  cleanup();
  clearViewAs();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it.each(['admin', 'maintainer'] as const)(
  'lets an attested %s manage a coming-soon game from its Settings',
  async (role) => {
    const fetcher = openGames(role);
    await openSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Grant access' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Grant early access?' });
    fireEvent.change(within(dialog).getByLabelText('Tester email'), { target: { value: 'tester@example.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/admin/games/game/early-access',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'tester@example.test' }) }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Flag abuse' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'spam' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/admin/games/game/flag-abuse',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ reason: 'spam' }) }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delist' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    const spotlight = screen.getByRole('region', { name: 'Moon Garden spotlight' });
    expect(await within(spotlight).findByText('Delisted')).toBeVisible();
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/admin/games/game/delist',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.getByRole('button', { name: 'Play Moon Garden' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delist' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Flag abuse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/admin/games/game/flag-abuse',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ reason: 'harmful' }) }),
    );
  },
);

it('hides Settings moderation from an owner without the platform role', async () => {
  const fetcher = openGames('none', { ...game, ownerId: 'moderator', canManageAccess: true });
  await openCog();
  expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalledWith('/api/v1/admin/games?includeDelisted=1', expect.anything());
});

it('includes previously delisted games for staff and drops them in View as Maker', async () => {
  openGames('maintainer', game, [{ ...game, id: 'older', title: 'Old game', delistedAt: '2026-12-11T00:00:00Z' }]);
  expect(await screen.findByRole('button', { name: 'Old game: Delisted' })).toBeVisible();
  act(() => setViewAs('moderator', 'creator'));
  expect(screen.queryByRole('button', { name: 'Old game: Delisted' })).not.toBeInTheDocument();
});

it('lets staff retry the delisted directory while the active library is available', async () => {
  openGames('maintainer', game, [{ ...game, id: 'older', title: 'Old game', delistedAt: '2026-12-11T00:00:00Z' }], {
    failFirstDirectoryRequest: true,
  });
  expect(await screen.findByRole('region', { name: 'Moon Garden spotlight' })).toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Old game: Delisted' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

it('automatically opens the active game and keeps a newer delisted game selectable', async () => {
  const getComputedStyle = window.getComputedStyle.bind(window);
  const gridLayout = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudoElement) => {
    const styles = getComputedStyle(element, pseudoElement);
    if (!element.classList.contains('games-grid')) return styles;
    return new Proxy(styles, {
      get(target, property, receiver) {
        return property === 'gridTemplateColumns' ? '320px 320px' : Reflect.get(target, property, receiver);
      },
    });
  });
  let finishJobs!: () => void;
  const jobsReady = new Promise<void>((resolve) => {
    finishJobs = resolve;
  });
  try {
    openGames(
      'admin',
      game,
      [
        {
          ...game,
          id: 'newer',
          title: 'Newer game',
          createdAt: '2026-12-11T00:00:00Z',
          delistedAt: '2026-12-12T00:00:00Z',
        },
      ],
      { entry: '/all', jobsReady },
    );
    const delisted = await screen.findByRole('button', { name: 'Newer game: Delisted' });
    expect(screen.queryByRole('region', { name: /spotlight/ })).not.toBeInTheDocument();
    finishJobs();
    expect(await screen.findByRole('region', { name: 'Moon Garden spotlight' })).toBeVisible();
    fireEvent.click(delisted);
    expect(await screen.findByRole('region', { name: 'Newer game spotlight' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Play Newer game' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Newer game settings' })).toBeEnabled();
  } finally {
    finishJobs();
    gridLayout.mockRestore();
  }
});

it('drops privileged controls and their open confirmation when an admin views as Maker', async () => {
  openGames('admin');
  await openSettings();
  fireEvent.click(screen.getByRole('button', { name: 'Delist' }));
  expect(screen.getByRole('alertdialog', { name: 'Delist this game?' })).toBeVisible();
  act(() => setViewAs('moderator', 'creator'));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Versions' })).toBeVisible();
});

it('offers moderation on a released game without owner tools or early access', async () => {
  openGames('maintainer', { ...game, canManageRelease: false, releaseState: 'released' });
  await openCog();
  expect(screen.queryByRole('button', { name: 'Versions' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(screen.getByRole('button', { name: 'Flag abuse' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Grant access' })).not.toBeInTheDocument();
});

it.each([
  ['creating', 'Creating'],
  ['failed', 'Setup failed'],
] as const)('lets staff moderate a game with %s setup without launching it', async (creationStatus, statusLabel) => {
  openGames('admin', { ...game, creationStatus, releaseState: 'released', canPlay: true, canEdit: true }, [], {
    entry: '/all?spotlight=other',
  });
  const tile = await screen.findByRole('button', { name: `Moon Garden: ${statusLabel}` });
  expect(tile).toBeEnabled();
  fireEvent.click(tile);
  await openSettings();

  expect(screen.getByRole('button', { name: 'Flag abuse' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Delist' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Play Moon Garden' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Edit Moon Garden' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Coming Soon' }));
  fireEvent.click(
    within(screen.getByRole('alertdialog', { name: 'Mark Coming Soon?' })).getByRole('button', { name: 'Confirm' }),
  );
  expect(await screen.findByRole('button', { name: 'Grant access' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Play Moon Garden' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Edit Moon Garden' })).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('grid', { name: 'Your games' }), { key: 'Enter' });
  expect(screen.getByRole('region', { name: 'Moon Garden spotlight' })).toBeVisible();
});

it('lets a non-owner admin release a private coming-soon game and mark it Coming Soon again', async () => {
  const fetcher = openGames('admin', { ...game, visibility: 'private' });
  await openSettings();
  fireEvent.click(screen.getByRole('button', { name: 'Release' }));
  const release = screen.getByRole('alertdialog', { name: 'Release this game?' });
  fireEvent.click(within(release).getByRole('button', { name: 'Confirm' }));
  const comingSoon = await screen.findByRole('button', { name: 'Coming Soon' });
  expect(fetcher).toHaveBeenCalledWith(
    '/api/v1/games/game',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ releaseState: 'released' }) }),
  );
  expect(screen.queryByRole('button', { name: 'Grant access' })).not.toBeInTheDocument();

  fireEvent.click(comingSoon);
  const markSoon = screen.getByRole('alertdialog', { name: 'Mark Coming Soon?' });
  fireEvent.click(within(markSoon).getByRole('button', { name: 'Confirm' }));
  expect(await screen.findByRole('button', { name: 'Grant access' })).toBeVisible();
  expect(fetcher).toHaveBeenCalledWith(
    '/api/v1/games/game',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ releaseState: 'coming_soon' }) }),
  );
});
