import type { MiniCanvas, MiniContext } from '@gm/sdk/mini';
import { expect, it, vi } from 'vitest';

import { bitmapCanvas } from '../src/display/bitmap.js';

it('draws readable bitmap letters without violating frozen Mini context methods', () => {
  const fillRect = vi.fn<MiniContext['fillRect']>();
  const clearRect = vi.fn<MiniContext['clearRect']>();
  const context = Object.freeze({ fillRect, clearRect, textAlign: 'left', textBaseline: 'top' });
  const source: MiniCanvas = {
    width: 320,
    height: 240,
    getContext: () => context as unknown as MiniContext,
  };
  const renderer = bitmapCanvas(source).getContext('2d');
  renderer.clearRect(0, 0, 320, 240);
  renderer.fillText('L', 4, 8);

  expect(clearRect).toHaveBeenCalledWith(0, 0, 320, 240);
  expect(Math.min(...fillRect.mock.calls.map(([, y]) => y))).toBe(8);
  expect(Math.max(...fillRect.mock.calls.map(([, y, , height]) => y + height))).toBe(22);
});
