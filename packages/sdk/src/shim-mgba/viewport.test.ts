import { expect, it } from 'vitest';
import { fitViewport } from './viewport.js';

it('fits an integer-scaled framebuffer within safe bounds above the touch row', () => {
  const bounds = fitViewport(
    { w: 844, h: 390, dpr: 2, orientation: 'landscape', safe: { left: 47, right: 47, top: 0, bottom: 21 } },
    true,
  );
  expect(bounds.width).toBe(240);
  expect(bounds.height).toBe(160);
  expect(bounds.left).toBeGreaterThanOrEqual(47);
  expect(bounds.top + bounds.height).toBeLessThanOrEqual(390 - 21 - 140);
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
