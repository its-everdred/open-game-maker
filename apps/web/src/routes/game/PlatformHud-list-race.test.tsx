import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameFrameController } from '../../features/editor/frame';
import { PlatformHud } from './PlatformHud';

afterEach(cleanup);

it('ignores an old initial slot list after a newer save refresh', async () => {
  let emit!: (save: { saveSchemaVersion: number; data: unknown }) => void;
  let finishInitial!: (result: { available: true; value: { slots: never[] } }) => void;
  const frame = {
    onSaveWrite: vi.fn((callback) => {
      emit = callback;
      return vi.fn();
    }),
    onEvent: vi.fn(() => vi.fn()),
    onSaveLoadError: vi.fn(() => vi.fn()),
    setSettings: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  } as unknown as GameFrameController;
  const list = vi
    .fn()
    .mockImplementationOnce(() => new Promise((resolve) => (finishInitial = resolve)))
    .mockResolvedValue({ available: true, value: { slots: [{ slotId: 'auto', headRevision: 2, status: 'ok' }] } });
  const write = vi.fn().mockResolvedValue(undefined);
  const saveContext = { branch: 'main', buildId: 'build' };
  render(
    <PlatformHud
      build="draft"
      frame={frame}
      gameId="game"
      paused={false}
      saveContext={saveContext}
      saves
      onResume={vi.fn()}
      saveApi={{ localFirst: true, list, read: vi.fn(), write }}
    />,
  );
  await waitFor(() => expect(frame.onSaveWrite).toHaveBeenCalled());
  act(() => emit({ saveSchemaVersion: 1, data: { n: 1 } }));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  await act(async () => finishInitial({ available: true, value: { slots: [] } }));
  act(() => emit({ saveSchemaVersion: 1, data: { n: 2 } }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  expect(write.mock.calls[1]?.[3]).toBe(2);
});
