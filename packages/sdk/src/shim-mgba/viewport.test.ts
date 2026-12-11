import { expect, it } from 'vitest';
import type { Viewport } from '@ogm/contracts';
import { fitViewport, TOUCH_ROW_PX } from './viewport.js';

const phonePortrait: Viewport = {
  w: 390,
  h: 844,
  dpr: 3,
  orientation: 'portrait',
  safe: { left: 0, right: 0, top: 47, bottom: 34 },
};
const phoneLandscape: Viewport = {
  w: 844,
  h: 390,
  dpr: 3,
  orientation: 'landscape',
  safe: { left: 47, right: 47, top: 0, bottom: 21 },
};
const tablet: Viewport = {
  w: 820,
  h: 1180,
  dpr: 3,
  orientation: 'portrait',
  safe: { left: 0, right: 0, top: 24, bottom: 20 },
};

it.each([
  ['phone portrait', 1, phonePortrait, 240, 160],
  ['phone portrait', 2, phonePortrait, 360, 240],
  ['phone portrait', 3, phonePortrait, 320, 640 / 3],
  ['phone landscape', 1, phoneLandscape, 240, 160],
  ['phone landscape', 2, phoneLandscape, 240, 160],
  ['phone landscape', 3, phoneLandscape, 320, 640 / 3],
  ['tablet', 1, tablet, 720, 480],
  ['tablet', 2, tablet, 720, 480],
  ['tablet', 3, tablet, 800, 1600 / 3],
])('fits whole device pixels above the touch row on %s at DPR %d', (_name, dpr, view, width, height) => {
  const bounds = fitViewport({ ...view, dpr }, true);
  expect(bounds.width).toBeCloseTo(width);
  expect(bounds.height).toBeCloseTo(height);
  for (const edge of [bounds.left, bounds.top, bounds.width, bounds.height]) {
    expect(edge * dpr).toBeCloseTo(Math.round(edge * dpr), 8);
  }
  expect(bounds.left).toBeGreaterThanOrEqual(view.safe.left);
  expect(bounds.left + bounds.width).toBeLessThanOrEqual(view.w - view.safe.right);
  expect(bounds.top).toBeGreaterThanOrEqual(view.safe.top);
  expect(bounds.top + bounds.height).toBeLessThanOrEqual(view.h - view.safe.bottom - TOUCH_ROW_PX);
});

it('aligns a fractional safe-area viewport to device pixels when there is room', () => {
  const view = { ...phonePortrait, dpr: 1.25, safe: { ...phonePortrait.safe, left: 0.2, right: 0.8 } };
  const bounds = fitViewport(view, true);
  expect(bounds.width).toBe(384);
  expect(view.dpr * bounds.left).toBeCloseTo(3, 8);
});

it('keeps fractional safe insets when pixel alignment would clip an exact fit', () => {
  const view = { ...phonePortrait, w: 241, dpr: 2, safe: { ...phonePortrait.safe, left: 0.2, right: 0.8 } };
  const bounds = fitViewport(view, true);
  expect(bounds.left).toBe(view.safe.left);
  expect(bounds.width).toBe(240);
});

it('uses DPR 1 when the reported ratio is invalid', () => {
  expect(fitViewport({ ...phonePortrait, dpr: 0 }, true)).toEqual(fitViewport({ ...phonePortrait, dpr: 1 }, true));
});

it('keeps an undersized device framebuffer visible at low DPR', () => {
  const bounds = fitViewport({ ...phonePortrait, w: 250, dpr: 0.75 }, true);
  expect(bounds.width).toBeCloseTo(250);
  expect(bounds.width / bounds.height).toBeCloseTo(1.5);
});
it('shrinks without stretching when the safe region is smaller than native size', () => {
  const bounds = fitViewport(
    { w: 180, h: 120, dpr: 1, orientation: 'landscape', safe: { left: 0, right: 0, top: 0, bottom: 0 } },
    false,
  );
  expect(bounds.width / bounds.height).toBe(1.5);
  expect(bounds.width).toBe(180);
});
it('scales a non-GBA framebuffer by whole steps too', () => {
  const bounds = fitViewport(
    { w: 1000, h: 1000, dpr: 1, orientation: 'landscape', safe: { left: 0, right: 0, top: 0, bottom: 0 } },
    false,
    { width: 160, height: 144 },
  );
  expect([bounds.width, bounds.height]).toEqual([960, 864]);
});
