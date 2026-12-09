import type { MouseEvent, PointerEvent } from 'react';

// A restrained Apple TV-style tilt (ticket 2161): the card leans up to 10 degrees toward a touch (4 toward the mouse) and lifts
// on a deeper shadow; on release it eases back. A vertical drag stays a scroll (the tile is touch-action
// pan-y, so the browser cancels the pointer and the card settles), and a sideways slide never selects the game.
const MAX_TILT = 10;
const MOUSE_TILT = 4;
const SLIDE = 10;

let start: { x: number; y: number; moved: boolean } | null = null;
let swallowUntil = 0;

function lean(tile: HTMLElement, event: PointerEvent<HTMLElement>) {
  if (tile.closest('.is-selected') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = tile.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
  const max = event.pointerType === 'mouse' ? MOUSE_TILT : MAX_TILT;
  tile.style.setProperty('--tilt-x', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
  tile.style.setProperty('--tilt-y', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
  // Unitless -1..1 offsets for the logo's parallax over the cover (ticket 2282).
  tile.style.setProperty('--tilt-px', ((x - 0.5) * 2).toFixed(3));
  tile.style.setProperty('--tilt-py', ((y - 0.5) * 2).toFixed(3));
  tile.classList.add('is-tilting');
}

function settle(tile: HTMLElement) {
  tile.classList.remove('is-tilting');
}

export const tiltHandlers = {
  onPointerDown(event: PointerEvent<HTMLElement>) {
    // A slide's own click (if the browser sends one) always arrives before the next press.
    swallowUntil = 0;
    if (event.pointerType === 'mouse') return;
    start = { x: event.clientX, y: event.clientY, moved: false };
    lean(event.currentTarget, event);
  },
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') {
      if (!start) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLIDE) start.moved = true;
    }
    lean(event.currentTarget, event);
  },
  onPointerUp(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse') return;
    if (start?.moved) swallowUntil = performance.now() + 400;
    start = null;
    settle(event.currentTarget);
  },
  onPointerCancel(event: PointerEvent<HTMLElement>) {
    start = null;
    settle(event.currentTarget);
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    settle(event.currentTarget);
  },
  onClickCapture(event: MouseEvent<HTMLElement>) {
    settle(event.currentTarget);
    if (performance.now() < swallowUntil) {
      swallowUntil = 0;
      event.preventDefault();
      event.stopPropagation();
    }
  },
};
