import { describe, expect, it, vi } from 'vitest';
import { tapGameStep } from '../src/qa-tap-path.js';

describe('game title tap path', () => {
  it('taps canvas coordinates using the displayed canvas size', async () => {
    const tap = vi.fn();
    const locator = {
      filter: () => locator,
      first: () => locator,
      boundingBox: async () => ({ width: 200, height: 100 }),
      tap,
    };
    const frame = { locator: () => locator } as unknown as Parameters<typeof tapGameStep>[1];
    await tapGameStep({} as Parameters<typeof tapGameStep>[0], frame, '@0.5,0.8', 3000);
    expect(tap).toHaveBeenCalledWith({ position: { x: 100, y: 80 }, timeout: 3000 });
  });

  it('rejects coordinates outside the canvas', async () => {
    const frame = {} as Parameters<typeof tapGameStep>[1];
    await expect(tapGameStep({} as Parameters<typeof tapGameStep>[0], frame, '@1.1,0.5', 3000)).rejects.toThrow(
      'invalid normalized canvas tap coordinates',
    );
  });
});
