import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';

import { registerTestApi } from '../../app/testHook';
import { useAdminMe } from '../admin/api';
import { useSession } from '../../lib/api/session';
import { set as setMusic } from '../../lib/sound';
import { api } from '../../lib/api/client';
import { GameCell } from './GameCell';
import { GlassOrb } from '../../components/glass';
import {
  cancelGlides,
  fitExitingLayers,
  glideCover,
  glideTiles,
  measureCovers,
  measureTiles,
  type CoverRect,
  type TileRects,
} from './flip';
import { GameDetail } from './GameDetail';
import { HomeHero } from './HomeHero';
import { HomeActivity } from './HomeActivity';
import { HomeLandscape } from './HomeLandscape';
import { GameAccess } from './GameAccess';
import { startTrailer, stopOtherTrailers, stopTrailers } from './trailerVideo';
import { mergeShowcase } from './showcase';
import { Tile } from './Tile';
import { TransitionGrid } from './TransitionGrid';
import { type GameSummary, type JobView } from './types';
import { indexActiveJobs, useActiveJobs } from './useActiveJobs';
import { useBranches } from './useBranches';
import { useGames } from './useGames';
import { measureGridColumns, useGridNav } from './useGridNav';
import { useGridCapacity } from './useGridCapacity';
import './games.css';
import './games-responsive.css';

// Cards a phone or a desktop row shows before scrolling: their art loads first.
const FIRST_SCREEN = 4;
const NO_GAMES: GameSummary[] = [];
let gamesApiRegistered = false;
const gamesTestSnapshot: { selected: string | null; tiles: string[] } = { selected: null, tiles: [] };

export function GamesScreen() {
  const [accessGame, setAccessGame] = useState<GameSummary | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const spotlightDismissed = isSpotlightDismissed(location.state);

  const { data: session } = useSession();
  const me = useAdminMe(Boolean(session));
  const role = me.attested !== false && me.data?.user?.id === session?.user?.id ? me.data?.capability : undefined;
  const gamesQuery = useGames(role);
  const canCreate =
    Boolean(session?.user?.id) &&
    me.attested !== false &&
    me.data?.user?.id === session?.user?.id &&
    me.data?.capability === 'creator';
  const release = useMutation({
    mutationFn: ({ gameId, releaseState }: { gameId: string; releaseState: 'released' | 'coming_soon' }) =>
      api(`/games/${encodeURIComponent(gameId)}`, { method: 'PATCH', json: { releaseState } }),
    onSuccess: () => gamesQuery.refetch(),
  });
  const jobsQuery = useActiveJobs();
  const realGames =
    role === 'player' && (gamesQuery.isFetching || gamesQuery.isError) ? NO_GAMES : (gamesQuery.data ?? NO_GAMES);
  const games = useMemo(() => mergeShowcase(realGames), [realGames]);
  const jobs = canCreate ? (jobsQuery.data ?? []) : [];
  const selectedId = searchParams.get('spotlight');
  const selected = games.find((game) => game.id === selectedId) ?? null;
  const goblin = realGames.find(
    (item) => item.slug === 'goblin-cellar' || (!item.slug && item.title === 'Goblin Cellar'),
  );
  const target = selected?.id.startsWith('showcase:')
    ? selected.showcase?.id === 'goblin-cellar'
      ? goblin
      : null
    : selected;
  const branchesQuery = useBranches(target?.id ?? null);
  const branches = branchesQuery.data ?? [];
  const gridRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const phoneLayout = usePhoneLayout();
  const landscapeLayout = useLandscapeLayout();
  const pendingRects = useRef<TileRects | null>(null);
  const pendingFocusId = useRef<string | null>(null);
  const pendingCovers = useRef<Map<string, CoverRect> | null>(null);
  const scrollSettling = useRef<{ id: string; key: string; finish(align?: boolean): void } | null>(null);
  const previousRects = useRef<TileRects>(new Map());
  const previousCovers = useRef(new Map<string, CoverRect>());
  const lastLayout = useRef<{ games: GameSummary[]; selectedId: string | null } | null>(null);
  const activeJobs = useMemo(() => indexActiveJobs(jobs), [jobs]);
  const sortedGames = useMemo(() => sortGames(games, activeJobs), [games, activeJobs]);
  const selectedIndex = selected ? sortedGames.findIndex((game) => game.id === selected.id) : null;
  const showHero = phoneLayout && !selected && sortedGames.length > 0;
  const showLandscape = landscapeLayout && !phoneLayout && !selected && sortedGames.length > 0;
  const showDesktop = !phoneLayout && !landscapeLayout && !selected && sortedGames.length > 0;
  const visibleGames = useMemo(() => (showHero ? sortedGames.slice(1) : sortedGames), [showHero, sortedGames]);
  const gridCapacity = useGridCapacity(gridRef, sortedGames.length > 0);
  const initialViewChosen = useRef(false);
  const fitsThumbnailRow = gridCapacity !== null && sortedGames.length <= gridCapacity;

  useEffect(() => {
    setMusic('menu');
    return () => setMusic('off');
  }, []);
  useEffect(() => () => stopTrailers(), []);
  useEffect(() => () => scrollSettling.current?.finish(), []);
  useEffect(() => stopOtherTrailers(selected?.trailerUrl), [selected?.trailerUrl]);
  useLayoutEffect(() => {
    if (!selectedId) return;
    return () => {
      scrollSettling.current?.finish();
      scrollSettling.current = null;
      window.scrollTo({ top: window.scrollY, behavior: 'instant' });
    };
  }, [selectedId]);

  const branch = branches.find((item) => item.name === 'main') ?? branches[0];
  const canOpen = Boolean(
    (selected?.id.startsWith('showcase:') && selected.showcase?.id !== 'goblin-cellar') || (selected && target),
  );

  const captureTransition = () => {
    pendingRects.current = measureTiles(gridRef.current);
    pendingCovers.current = measureCovers(gridRef.current);
  };

  const select = (index: number) => {
    const game = sortedGames[index];
    if (!game) return;
    startTrailer(game);
    initialViewChosen.current = true;
    captureTransition();
    const next = new URLSearchParams(searchParams);
    next.set('spotlight', game.id);
    // Commit selection before another key can close it using the previous location.
    setSearchParams(next, { state: { scrollToSpotlight: game.id }, flushSync: true });
  };

  const close = () => {
    stopTrailers();
    scrollSettling.current?.finish();
    scrollSettling.current = null;
    window.scrollTo({ top: window.scrollY, behavior: 'instant' });
    initialViewChosen.current = true;
    const returningTo = selected?.id;
    captureTransition();
    const next = new URLSearchParams(searchParams);
    next.delete('spotlight');
    setSearchParams(next, { state: { spotlightDismissed: true } });
    pendingFocusId.current = returningTo ?? null;
  };

  const open = (index: number, mode: 'play' | 'edit' = 'play') => {
    const game = sortedGames[index];
    if (
      !game ||
      game.id !== selected?.id ||
      !canOpen ||
      game.canPlay === false ||
      (mode === 'edit' && game.canEdit === false)
    )
      return;
    if (game.id.startsWith('showcase:') && game.showcase && game.showcase.id !== 'goblin-cellar') {
      navigate(`/g/showcase/${encodeURIComponent(game.showcase.id)}?mode=${mode}`);
      return;
    }
    if (!target) return;
    // Opens at once; the game screen resolves main itself and shows the loading screen until the build is ready.
    const version = branch?.latestBuildId ? `v=${encodeURIComponent(branch.id)}&` : '';
    navigate(`/g/${encodeURIComponent(target.id)}?${version}mode=${mode}`);
  };

  const openHero = (game: GameSummary, mode: 'play' | 'edit') => {
    if (game.canPlay === false || (mode === 'edit' && game.canEdit === false)) return;
    if (game.id.startsWith('showcase:') && game.showcase && game.showcase.id !== 'goblin-cellar') {
      navigate(`/g/showcase/${encodeURIComponent(game.showcase.id)}?mode=${mode}`);
      return;
    }
    const actual = game.id.startsWith('showcase:') ? goblin : game;
    if (actual) navigate(`/g/${encodeURIComponent(actual.id)}?mode=${mode}`);
  };

  const nav = useGridNav({
    count: visibleGames.length,
    selectedIndex,
    columns: () => measureGridColumns(gridRef.current),
    onSelect: (index) => select(index + (showHero ? 1 : 0)),
    onOpen: (index) => open(index + (showHero ? 1 : 0)),
    onClose: close,
    containerRef: gridRef,
  });

  useEffect(() => {
    if (
      phoneLayout ||
      landscapeLayout ||
      showDesktop ||
      initialViewChosen.current ||
      gamesQuery.isPending ||
      gamesQuery.isFetching ||
      jobsQuery.isPending
    )
      return;
    if (sortedGames.length === 0) return;
    if (gridCapacity === null) return;

    initialViewChosen.current = true;
    if (selectedId || spotlightDismissed || !fitsThumbnailRow) return;
    const next = new URLSearchParams(searchParams);
    next.set('spotlight', sortedGames[0]!.id);
    setSearchParams(next, { replace: true });
  }, [
    fitsThumbnailRow,
    phoneLayout,
    landscapeLayout,
    showDesktop,
    gamesQuery.isPending,
    gamesQuery.isFetching,
    gridCapacity,
    jobsQuery.isPending,
    searchParams,
    selectedId,
    setSearchParams,
    sortedGames,
    spotlightDismissed,
  ]);

  useEffect(() => {
    if (!pendingFocusId.current || selectedId || !gridRef.current) return;
    if (showHero && pendingFocusId.current === sortedGames[0]?.id) {
      heroRef.current?.querySelector<HTMLButtonElement>('.home-hero-open')?.focus({ preventScroll: true });
      pendingFocusId.current = null;
      return;
    }
    const cell = [...gridRef.current.querySelectorAll<HTMLElement>('[data-game-id]')].find(
      (item) => item.dataset.gameId === pendingFocusId.current,
    );
    cell?.querySelector<HTMLButtonElement>('.game-tile')?.focus({ preventScroll: true });
    pendingFocusId.current = null;
  }, [selectedId, gamesQuery.isPending, showHero, sortedGames]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const previousSelection = lastLayout.current?.selectedId;
    if (lastLayout.current?.games !== sortedGames || previousSelection !== selectedId) {
      lastLayout.current = { games: sortedGames, selectedId };
      cancelGlides();
      fitExitingLayers(grid);
      if (previousSelection !== selectedId) {
        scrollSettling.current?.finish();
        scrollSettling.current = null;
      }
      if (
        selectedId &&
        previousSelection !== selectedId &&
        typeof location.state === 'object' &&
        location.state !== null &&
        (location.state as { scrollToSpotlight?: unknown }).scrollToSpotlight === selectedId
      ) {
        const cell = [...grid.querySelectorAll<HTMLElement>('[data-game-id]')].find(
          (item) => item.dataset.gameId === selectedId,
        );
        if (cell) {
          scrollToGame(cell);
          if (!selectedId.startsWith('showcase:'))
            scrollSettling.current = { id: selectedId, key: location.key, finish: settleGameScroll(cell) };
        }
      }
      const nextRects = measureTiles(grid);
      const before = pendingRects.current ?? previousRects.current;
      for (const id of new Set([selectedId, previousSelection])) {
        if (!id) continue;
        const cover = pendingCovers.current?.get(id) ?? previousCovers.current.get(id) ?? null;
        glideCover(grid, before, cover);
      }
      glideTiles(grid, before);
      pendingCovers.current = null;
      pendingRects.current = null;
      previousRects.current = nextRects;
    }
    return () => {
      previousRects.current = measureTiles(grid);
      previousCovers.current = measureCovers(grid);
    };
  }, [sortedGames, selectedId, gamesQuery.isPending, location.state]);

  useLayoutEffect(() => {
    gamesTestSnapshot.selected = selected?.id ?? null;
    gamesTestSnapshot.tiles = sortedGames.map((game) => game.id);
  }, [selected?.id, sortedGames]);
  useEffect(() => {
    if (gamesApiRegistered || !window.__ogmHost) return;
    gamesApiRegistered = true;
    registerTestApi('games', {
      selected: () => gamesTestSnapshot.selected,
      tiles: () => [...gamesTestSnapshot.tiles],
    });
  }, []);

  if (gamesQuery.isPending)
    return (
      <div className="games-loading" role="progressbar" aria-label="Loading">
        <span />
      </div>
    );

  return (
    <div className={`games-screen${fitsThumbnailRow ? ' games-single-row' : ''}`}>
      {gamesQuery.isError && games.length === 0 ? (
        <RetryLine onRetry={() => void gamesQuery.refetch()} />
      ) : (
        <>
          {(gamesQuery.isError || branchesQuery.isError) && (
            <RetryLine
              onRetry={() => void Promise.all([gamesQuery.refetch(), jobsQuery.refetch(), branchesQuery.refetch()])}
            />
          )}
          {sortedGames.length === 0 ? (
            <p className="games-empty">
              {role === 'player' ? 'No games available yet.' : 'No games yet. Start with a new idea.'}
            </p>
          ) : (
            <div
              className={`games-floor${showHero ? ' games-floor-home' : ''}${showLandscape ? ' games-floor-landscape' : ''}${showDesktop ? ' games-floor-desktop' : ''}`}
            >
              {(showHero || showLandscape || showDesktop) && (
                <HomeActivity
                  games={realGames}
                  jobs={jobs}
                  onOpen={(gameId) => navigate(`/g/${encodeURIComponent(gameId)}`, { state: { openActivity: true } })}
                />
              )}
              {showHero && sortedGames[0] && (
                <div ref={heroRef} className="games-home-hero">
                  <HomeHero
                    game={sortedGames[0]}
                    onOpen={() => select(0)}
                    onPlay={() => openHero(sortedGames[0]!, 'play')}
                    onEdit={canCreate && sortedGames[0].canEdit ? () => openHero(sortedGames[0]!, 'edit') : undefined}
                  />
                </div>
              )}
              {(showLandscape || showDesktop) && sortedGames[0] && (
                <HomeLandscape
                  game={sortedGames[0]}
                  desktop={showDesktop}
                  onPlay={() => openHero(sortedGames[0]!, 'play')}
                  onEdit={canCreate && sortedGames[0].canEdit ? () => openHero(sortedGames[0]!, 'edit') : undefined}
                />
              )}
              {showHero && visibleGames.length > 0 && <h2 className="games-home-heading">Yours</h2>}
              <TransitionGrid
                gridRef={gridRef}
                order={visibleGames}
                selectedId={selectedId}
                onSnapshot={captureTransition}
                onKeyDown={(event) => {
                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
                    initialViewChosen.current = true;
                  }
                  nav.onKeyDown(event);
                }}
              >
                {visibleGames.map((game, index) => (
                  <GameCell
                    key={game.id}
                    game={game}
                    selected={game.id === selected?.id}
                    eager={index < FIRST_SCREEN}
                    tile={
                      <>
                        <Tile
                          game={game}
                          sharedCover
                          compact={showHero || showLandscape || showDesktop}
                          eager={index < FIRST_SCREEN}
                          job={activeJobs.get(game.id)}
                          selected={false}
                          tabIndex={nav.tabIndexFor(index)}
                          onFocus={() => nav.focusAt(index)}
                          onClick={() => {
                            nav.focusAt(index);
                            select(index + (showHero ? 1 : 0));
                          }}
                        />
                      </>
                    }
                    spotlight={
                      game.id === selected?.id && selected ? (
                        <GameDetail
                          game={selected}
                          initialContentKey={location.key}
                          onInitialContentSettled={() => {
                            if (scrollSettling.current?.id === game.id && scrollSettling.current.key === location.key) {
                              scrollSettling.current.finish(true);
                              scrollSettling.current = null;
                            }
                          }}
                          sharedCover
                          job={activeJobs.get(selected.id)}
                          onPlay={() => open(selectedIndex ?? -1, 'play')}
                          onEdit={canCreate && selected.canEdit ? () => open(selectedIndex ?? -1, 'edit') : undefined}
                          onAccess={() => setAccessGame(selected)}
                          onPublish={() => navigate(`/g/${encodeURIComponent(selected.id)}/releases`)}
                          onVersions={() => navigate(`/g/${encodeURIComponent(selected.id)}/versions`)}
                          onActivity={() =>
                            navigate(`/g/${encodeURIComponent(selected.id)}`, { state: { openActivity: true } })
                          }
                          onRelease={() => release.mutate({ gameId: selected.id, releaseState: 'released' })}
                          onComingSoon={() => release.mutate({ gameId: selected.id, releaseState: 'coming_soon' })}
                          releasePending={release.isPending}
                          releaseError={release.isError && release.variables?.gameId === selected.id}
                          onClose={close}
                        />
                      ) : null
                    }
                  />
                ))}
              </TransitionGrid>
            </div>
          )}
        </>
      )}

      {accessGame && (
        <GameAccess gameId={accessGame.id} ownerId={accessGame.ownerId} onClose={() => setAccessGame(null)} />
      )}
      {!selected && canCreate && (
        <GlassOrb size="fab" tone="create" className="games-new" aria-label="New game" onClick={() => navigate('/new')}>
          <span className="plus" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            </svg>
          </span>
        </GlassOrb>
      )}
    </div>
  );
}

function settleGameScroll(cell: HTMLElement): (align?: boolean) => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  let height = cell.offsetHeight;
  let active = true;
  const observer = new ResizeObserver(() => {
    if (cell.offsetHeight === height) return;
    height = cell.offsetHeight;
    scrollToGame(cell);
  });
  const finish = (align = false) => {
    if (!active) return;
    active = false;
    observer.disconnect();
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.removeEventListener(type, stop, true);
    if (align && cell.offsetHeight !== height) scrollToGame(cell);
  };
  const stop = () => finish();
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, stop, true);
  observer.observe(cell);
  return finish;
}

function scrollToGame(cell: HTMLElement) {
  const rect = cell.getBoundingClientRect();
  const safeTop = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t')) || 0;
  const top = window.scrollY + rect.top - safeTop;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const bottom = window.scrollY + rect.bottom - window.innerHeight;
  window.scrollTo({
    top: Math.max(0, Math.min(maxScroll, cell.nextElementSibling && top <= maxScroll ? top : bottom)),
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}

// The dismissal rides on the history entry so the few-games select view stays dismissed.
function isSpotlightDismissed(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as { spotlightDismissed?: unknown }).spotlightDismissed === true
  );
}

function sortGames(games: GameSummary[], jobs: ReadonlyMap<string, JobView>): GameSummary[] {
  return [...games].sort((left, right) => {
    const leftPlaceholder = left.id.startsWith('showcase:');
    const rightPlaceholder = right.id.startsWith('showcase:');
    if (leftPlaceholder && rightPlaceholder) return 0;
    if (leftPlaceholder) return 1;
    if (rightPlaceholder) return -1;
    const recency = (right.lastPlayedAt ?? right.createdAt).localeCompare(left.lastPlayedAt ?? left.createdAt);
    if (recency) return recency;
    const building = Number(jobs.has(right.id)) - Number(jobs.has(left.id));
    return building || right.createdAt.localeCompare(left.createdAt) || left.title.localeCompare(right.title);
  });
}

function RetryLine({ onRetry }: { onRetry(): void }) {
  return (
    <p className="games-retry" role="alert">
      Couldn’t refresh the library.{' '}
      <button type="button" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

function usePhoneLayout(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  useEffect(() => {
    const update = () => setPhone(window.matchMedia('(max-width: 600px)').matches);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return phone;
}

function useLandscapeLayout(): boolean {
  const query = '(orientation: landscape) and (max-height: 600px)';
  const [landscape, setLandscape] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const update = () => setLandscape(window.matchMedia(query).matches);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return landscape;
}
