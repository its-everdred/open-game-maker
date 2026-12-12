import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useCloseMenuAfterCheckpoint } from './save-navigation';

it('leaves the menu and frame available until a final checkpoint succeeds', async () => {
  let finish!: (saved: boolean) => void;
  const checkpoint = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
  const setMenuOpen = vi.fn();
  const suppressed = { current: false };
  const view = renderHook(() => useCloseMenuAfterCheckpoint(checkpoint, suppressed, { current: true }, setMenuOpen));
  const first = view.result.current();
  expect(setMenuOpen).not.toHaveBeenCalled();
  finish(false);
  expect(await first).toBe(false);
  expect(setMenuOpen).not.toHaveBeenCalled();
  const second = view.result.current();
  finish(true);
  expect(await second).toBe(true);
  expect(suppressed.current).toBe(true);
  expect(setMenuOpen).toHaveBeenCalledWith(false);
  view.unmount();
});
