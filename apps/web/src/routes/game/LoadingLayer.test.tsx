import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoadingLayer } from './LoadingLayer';

const game = { familyId: 'f_goblins', title: 'Goblin Cellar' };
const art = (name: string) => `/api/v1/artifacts/media/d/game/build/media/${name}.png`;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('LoadingLayer', () => {
  it('shows embedded-logo landscape artwork in a foreground and blurred fill without a logo', () => {
    const view = render(
      <LoadingLayer
        game={{ ...game, logoInArt: true, logoUrl: '/logo.png', loadingUrls: { landscape: art('landscape') } }}
      />,
    );
    expect(view.container.querySelector('.game-loading-logo-area')).toBeNull();
    expect(view.container.querySelector('.game-loading-art img')).toHaveAttribute(
      'src',
      `${art('landscape')}?loadingPreview=1`,
    );
    expect(view.container.querySelector('.game-loading-art-fill img')).toHaveAttribute(
      'src',
      `${art('landscape')}?loadingPreview=1`,
    );
  });
  it('holds a neutral screen until metadata and cold artwork are ready', () => {
    const view = render(<LoadingLayer game={game} metadataReady={false} />);
    expect(view.container.querySelector('.game-loading-layer')).toHaveClass('is-neutral');
    const withArt = { ...game, loadingUrls: { portrait: art('p'), landscape: art('l') } };
    view.rerender(<LoadingLayer game={withArt} />);
    expect(view.container.querySelector('.game-loading-layer')).toHaveClass('is-neutral');
    fireEvent.load(view.container.querySelector('.game-loading-art img')!);
    expect(view.container.querySelector('.game-loading-layer')).not.toHaveClass('is-neutral');
    view.rerender(
      <LoadingLayer game={{ ...withArt, loadingUrls: { portrait: art('new'), landscape: art('new-l') } }} />,
    );
    expect(view.container.querySelector('.game-loading-layer')).toHaveClass('is-neutral');
    fireEvent.error(view.container.querySelector('.game-loading-art img')!);
    expect(view.container.querySelector('.game-loading-layer')).not.toHaveClass('is-neutral');
  });
  it('immediately exposes byte progress as a percentage', () => {
    vi.useFakeTimers();
    const view = render(<LoadingLayer game={game} load={{ phase: 'ready', loaded: 0, total: 100, done: false }} />);

    expect(view.container.querySelector('[role="progressbar"][aria-label="Loading"]')).toHaveAttribute(
      'aria-valuenow',
      '0',
    );

    view.rerender(<LoadingLayer game={game} load={{ phase: 'ready', loaded: 50, total: 100, done: false }} />);
    expect(view.container.querySelector('[role="progressbar"][aria-label="Loading"]')).toHaveAttribute(
      'aria-valuenow',
      '50',
    );

    view.rerender(<LoadingLayer game={game} load={{ phase: 'ready', loaded: 100, total: 100, done: false }} />);
    expect(view.container.querySelector('[role="progressbar"][aria-label="Loading"]')).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
  });

  it('uses orientation-specific artwork and keeps the screen until the first frame', () => {
    vi.useFakeTimers();
    const gameWithArt = { ...game, loadingUrls: { portrait: art('p'), landscape: art('l') } };
    const load = { phase: 'ready' as const, loaded: 100, total: 100, done: true };
    const view = render(<LoadingLayer game={gameWithArt} load={load} firstFrame={false} />);
    expect(view.container.querySelector('source')).toHaveAttribute('srcset', `${art('l')}?loadingPreview=1`);
    expect(view.container.querySelector('picture img')).toHaveAttribute('src', `${art('p')}?loadingPreview=1`);
    expect(view.container.querySelector('.game-loading-layer')).not.toHaveClass('is-done');
    view.rerender(<LoadingLayer game={gameWithArt} load={load} firstFrame />);
    act(() => vi.advanceTimersByTime(50));
    expect(view.container.querySelector('.game-loading-layer')).toHaveClass('is-done');
  });

  it('selects optimized loading image variants for each orientation', () => {
    const image = (path: string) => ({
      width: 640,
      height: 360,
      sources: {
        avif: [{ width: 320, path: `${path}.avif` }],
        webp: [{ width: 320, path: `${path}.webp` }],
        png: [
          { width: 320, path: `${path}.png` },
          { width: 1440, path: `${path}-large.png` },
        ],
      },
    });
    const view = render(
      <LoadingLayer
        game={{
          ...game,
          loadingUrls: { portrait: art('p'), landscape: art('l') },
          loadingImages: { portrait: image('/p'), landscape: image('/l') },
        }}
      />,
    );
    expect(view.container.querySelector('source[media="(orientation: landscape)"][type="image/avif"]')).toHaveAttribute(
      'srcset',
      '/l.avif 320w',
    );
    expect(view.container.querySelector('source:not([media])[type="image/avif"]')).toHaveAttribute(
      'srcset',
      '/p.avif 320w',
    );
    expect(view.container.querySelector('.game-loading-art img')).toHaveAttribute(
      'src',
      `${art('p')}?loadingPreview=1`,
    );
    expect(view.container.querySelector('.game-loading-art img')).not.toHaveAttribute('srcset');
    expect(view.container.querySelector('source[media="(orientation: landscape)"][type="image/png"]')).toHaveAttribute(
      'srcset',
      `${art('l')}?loadingPreview=1`,
    );
    expect(view.container.querySelector('.game-loading-layer')).toHaveClass('is-neutral');
    fireEvent.load(view.container.querySelector('.game-loading-art img')!);
    expect(view.container.querySelector('.game-loading-layer')).not.toHaveClass('is-neutral');
  });

  it('uses the bounded proxy when a build has no small PNG variant', () => {
    const image = {
      width: 1440,
      height: 2560,
      sources: {
        avif: [{ width: 1440, path: '/large.avif' }],
        webp: [{ width: 1440, path: '/large.webp' }],
        png: [{ width: 1440, path: '/large.png' }],
      },
    };
    const view = render(
      <LoadingLayer
        game={{ ...game, loadingUrls: { landscape: art('loading') }, loadingImages: { landscape: image } }}
      />,
    );
    expect(view.container.querySelector('.game-loading-art img')).toHaveAttribute(
      'src',
      `${art('loading')}?loadingPreview=1`,
    );
    expect(view.container.querySelector('.game-loading-art img')).not.toHaveAttribute('srcset');
  });

  it('routes legacy games-origin artwork through the authenticated bounded proxy', () => {
    vi.stubEnv('VITE_GAMES_ORIGIN', 'https://games.example.test');
    const view = render(
      <LoadingLayer
        game={{ ...game, loadingUrls: { landscape: 'https://games.example.test/g/game/build/media/loading.png' } }}
      />,
    );
    expect(view.container.querySelector('.game-loading-art img')).toHaveAttribute(
      'src',
      `${art('loading')}?loadingPreview=1`,
    );
    const digest = 'a'.repeat(64);
    view.rerender(
      <LoadingLayer
        gameId="game"
        buildId="build"
        game={{ ...game, loadingUrls: { landscape: `https://games.example.test/a/${digest}.png` } }}
      />,
    );
    expect(view.container.querySelector('.game-loading-art img')).toHaveAttribute(
      'src',
      `/api/v1/artifacts/media/d/game/build/a/${digest}.png?loadingPreview=1`,
    );
  });

  it('returns before paint when another frame starts after the fade', () => {
    vi.useFakeTimers();
    const seen: boolean[] = [];
    const done = { phase: 'ready' as const, loaded: 10, total: 10, done: true };
    function Probe({ loading }: { loading: boolean }) {
      const root = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        if (loading) seen.push(root.current?.querySelector('.game-loading-layer') !== null);
      }, [loading]);
      return (
        <div ref={root}>
          <LoadingLayer game={game} load={{ ...done, done: !loading }} firstFrame={!loading} />
        </div>
      );
    }
    const view = render(<Probe loading={false} />);
    act(() => vi.advanceTimersByTime(50));
    act(() => vi.advanceTimersByTime(250));
    expect(view.container.querySelector('.game-loading-layer')).toBeNull();
    view.rerender(<Probe loading />);
    expect(seen).toEqual([true]);
  });

  it('shows the game logo while loading', () => {
    const view = render(<LoadingLayer game={{ ...game, logoUrl: '/logo.png' }} />);
    expect(view.container.querySelector('.game-loading-logo')).toHaveAttribute('src', '/logo.png');
    expect(view.container.querySelectorAll('.game-loading-logo')).toHaveLength(1);
    expect(view.container.querySelector('.game-loading-logo')?.parentElement).toHaveClass('game-loading-logo-area');
  });

  it('keeps an optimized logo inside the centered loading area', () => {
    const logoImage = {
      width: 640,
      height: 360,
      sources: {
        avif: [{ width: 640, path: '/logo.avif' }],
        webp: [{ width: 640, path: '/logo.webp' }],
        png: [{ width: 640, path: '/logo.png' }],
      },
    };
    const view = render(<LoadingLayer game={{ ...game, logoUrl: '/logo.png', logoImage }} />);
    const picture = view.container.querySelector('.game-loading-logo-area picture');
    expect(picture?.querySelector('.game-loading-logo')).toHaveAttribute('src', '/logo.webp');
    expect(view.container.querySelectorAll('.game-loading-logo')).toHaveLength(1);
  });

  it('keeps the layer over the live game for its fade, then removes it', () => {
    vi.useFakeTimers();
    const view = render(<LoadingLayer game={game} load={{ phase: 'ready', loaded: 50, total: 100, done: false }} />);
    act(() => vi.advanceTimersByTime(150));

    view.rerender(
      <LoadingLayer game={game} load={{ phase: 'ready', loaded: 50, total: 100, done: true }} firstFrame />,
    );
    act(() => vi.advanceTimersByTime(50));
    expect(view.container.querySelector('[role="progressbar"]')?.closest('.game-loading-layer')).toHaveClass('is-done');

    act(() => vi.advanceTimersByTime(250));
    expect(view.container.querySelector('[role="progressbar"][aria-label="Loading"]')).toBeNull();
  });

  it('removes the layer without a fade when reduced motion is requested', () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    const view = render(<LoadingLayer game={game} load={{ phase: 'ready', loaded: 50, total: 100, done: false }} />);
    act(() => vi.advanceTimersByTime(150));

    view.rerender(
      <LoadingLayer game={game} load={{ phase: 'ready', loaded: 50, total: 100, done: true }} firstFrame />,
    );
    act(() => vi.advanceTimersByTime(50));

    expect(view.container.querySelector('[role="progressbar"][aria-label="Loading"]')).toBeNull();
  });
});
