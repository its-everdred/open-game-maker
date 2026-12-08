import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { holdCoverStill } from './coverStill';
import { GameCell } from './GameCell';
import * as trailers from './trailerVideo';
import type { GameSummary } from './types';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false })),
  );
  // The landscape panel is fixed by the stylesheet, which jsdom does not load.
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ position: 'fixed' } as CSSStyleDeclaration);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const game = (id: string) =>
  ({ id, title: id, createdAt: '', ownerId: '', familyId: '', repo: null, coverUrl: `/${id}.png` }) as GameSummary;
const slot = (
  <section>
    <span data-cover-slot />
  </section>
);

function grid(selected: 'a' | 'b') {
  return (
    <div>
      {(['a', 'b'] as const).map((id) => (
        <GameCell key={id} game={game(id)} selected={id === selected} tile={slot} spotlight={slot} />
      ))}
    </div>
  );
}

const outgoingArt = (root: HTMLElement) => root.querySelector('[data-game-id="a"] .game-cell-exiting img');

it('keeps the old art on top until the next art has loaded, so a selection change never empties the screen', () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  const view = render(grid('a'));
  view.rerender(grid('b'));

  act(() => vi.advanceTimersByTime(5_000));
  expect(outgoingArt(view.container)).toHaveAttribute('src', '/a.png');
  expect(outgoingArt(view.container)).toHaveAttribute('loading', 'eager');
  expect(view.container.querySelector('.game-cell-exiting')).toHaveAttribute('data-waiting');

  act(() => {
    view.container.querySelector('[data-game-id="b"] .game-cell-spotlight img')!.dispatchEvent(new Event('load'));
  });
  expect(view.container.querySelector('.game-cell-exiting')).not.toHaveAttribute('data-waiting');
  expect(outgoingArt(view.container)).not.toBeNull();

  act(() => vi.advanceTimersByTime(300));
  expect(view.container.querySelector('.game-cell-exiting')).toBeNull();
});

it('drops the still when the same game is picked again, leaving only its live cover', () => {
  const view = render(grid('a'));
  view.rerender(grid('b'));
  view.rerender(grid('a'));

  const panel = view.container.querySelector('[data-game-id="a"] .game-cell-spotlight')!;
  expect(panel.querySelectorAll('img')).toHaveLength(1);
});

it('holds a playing trailer\u2019s frame over the cover, so switching does not cut back to the poster', () => {
  const video = document.createElement('video');
  vi.spyOn(trailers, 'playedTrailer').mockReturnValue(video);
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never);
  const layer = document.createElement('div');
  layer.innerHTML = '<span data-cover-slot></span>';

  holdCoverStill(layer, document.createElement('span'), '/a.mp4');

  expect(layer.querySelector('[data-cover-still] canvas')).toHaveClass('game-cover-image', 'is-held');
  expect(drawImage).toHaveBeenCalledWith(video, 0, 0);
});
