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
  const offsetX = (x - 0.5) * 2;
  const offsetY = (y - 0.5) * 2;
  const max = event.pointerType === 'mouse' ? MOUSE_TILT : MAX_TILT;
  tile.style.setProperty('--tilt-x', `${(-offsetY * max).toFixed(2)}deg`);
  tile.style.setProperty('--tilt-y', `${(offsetX * max).toFixed(2)}deg`);
  // Cap the combined parallax offset so the logo moves up to 8px even at a corner.
  const parallaxScale = Math.max(1, Math.hypot(offsetX, offsetY));
  tile.style.setProperty('--tilt-px', String(offsetX / parallaxScale));
  tile.style.setProperty('--tilt-py', String(offsetY / parallaxScale));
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
