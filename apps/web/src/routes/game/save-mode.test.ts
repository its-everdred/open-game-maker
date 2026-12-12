import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useSaveAwareMode } from './save-mode';

it('does not enter edit mode until the final checkpoint has succeeded', async () => {
  let finish!: (saved: boolean) => void;
  const checkpoint = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
  const setSearchParams = vi.fn();
  const setMenuOpen = vi.fn();
  const view = renderHook(() =>
    useSaveAwareMode({
      mode: 'play',
      canCreate: true,
      canEdit: true,
      roomPeer: false,
      role: undefined,
      session: undefined,
      checkpoint,
      searchParams: new URLSearchParams(),
      setSearchParams,
      setMenuOpen,
      suppressMenuStart: { current: false },
      onPlay: vi.fn(),
    }),
  );
  const pending = view.result.current.requestMode('edit');
  expect(setSearchParams).not.toHaveBeenCalled();
  finish(false);
  expect(await pending).toBe(false);
  expect(setSearchParams).not.toHaveBeenCalled();
  const second = view.result.current.requestMode('edit');
  finish(true);
  expect(await second).toBe(true);
  expect(setSearchParams).toHaveBeenCalledWith(expect.any(URLSearchParams), { replace: true });
  expect(setMenuOpen).toHaveBeenCalledWith(false);
  view.unmount();
});
