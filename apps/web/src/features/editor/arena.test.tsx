import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BRIDGE_MAX_BYTES } from '@ogm/contracts/browser';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import * as gamepad from '../../lib/input/gamepad';
import * as notify from '../../lib/notify/slice';
import { ArenaPanel, ArenaSurface, useArena } from './arena';
import type { GameFrameController } from './frame';

afterEach(cleanup);

it('places projected enemies, plays and resets the unchanged authored layout, then removes one', async () => {
  const send = vi.fn();
  const setMode = vi.fn();
  const setPlaying = vi.fn();
  const frame = {
    editorArena: send,
    setMode,
    project: vi.fn().mockResolvedValue([12, 0, -4]),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', setPlaying);
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime', data: { hp: 17 } }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  const surface = screen.getByLabelText('Arena placement');
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 100, height: 200 } as DOMRect);
  fireEvent.pointerUp(surface, { button: 0, clientX: 35, clientY: 120 });
  await waitFor(() => expect(frame.project).toHaveBeenCalledWith(0.25, 0.5, 'slime'));
  await screen.findByRole('button', { name: 'Remove Slime (12, 0, -4)' });
  const received = send.mock.lastCall![0].layout;
  const layout = structuredClone(received);
  expect(layout).toEqual([{ id: expect.any(String), enemy: 'slime', position: [12, 0, -4], data: { hp: 17 } }]);
  received[0].position[0] = 999;
  received[0].data.hp = 999;
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(send).toHaveBeenLastCalledWith({ phase: 'play', layout });
  expect(setMode).toHaveBeenLastCalledWith('play');
  send.mock.lastCall![0].layout[0].position[0] = 123;
  send.mock.lastCall![0].layout[0].data.hp = 123;
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(send).toHaveBeenLastCalledWith({ phase: 'reset', layout });
  expect(setMode).toHaveBeenLastCalledWith('edit');
  expect(setPlaying).toHaveBeenLastCalledWith(false);
  fireEvent.click(screen.getByRole('button', { name: 'Remove Slime (12, 0, -4)' }));
  expect(send).toHaveBeenLastCalledWith({ phase: 'edit', layout: [] });
});

it('waits for a selected position to project before starting play', async () => {
  let resolve!: (position: [number, number, number]) => void;
  const send = vi.fn();
  const frame = {
    editorArena: send,
    setMode: vi.fn(),
    project: () =>
      new Promise((done) => {
        resolve = done;
      }),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  await act(async () => resolve([1, 2, 3]));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(send).toHaveBeenLastCalledWith({
    phase: 'play',
    layout: [expect.objectContaining({ enemy: 'slime', position: [1, 2, 3] })],
  });
});

it('rejects an oversized placement before updating the game or authored layout', async () => {
  const send = vi.fn();
  const placement = { id: 'x'.repeat(36), enemy: 'slime', position: [1, 0, 1], data: '' };
  const envelope = {
    v: 1,
    id: 'x'.repeat(64),
    t: 'editor.arena',
    payload: { phase: 'reset', layout: [placement], operationId: 'x'.repeat(64) },
  };
  const data = 'x'.repeat(BRIDGE_MAX_BYTES - JSON.stringify(envelope).length + 1);
  expect(
    JSON.stringify({ ...envelope, payload: { phase: 'reset', layout: [{ ...placement, data }] } }).length,
  ).toBeLessThanOrEqual(BRIDGE_MAX_BYTES);
  const frame = {
    editorArena: send,
    setMode: vi.fn(),
    project: vi.fn().mockResolvedValue([1, 0, 1]),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime', data }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  expect(await screen.findByRole('alert')).toHaveTextContent('The arena is full');
  expect(send).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: /Remove Slime/ })).not.toBeInTheDocument();
});

it('reports a failed projection and permits another attempt', async () => {
  const frame = {
    editorArena: vi.fn(),
    setMode: vi.fn(),
    project: vi.fn().mockRejectedValue(new Error('timeout')),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not place the enemy');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled());
});

it('finishes a pending placement before closing the arena', async () => {
  let resolve!: (position: [number, number, number]) => void;
  let close!: () => void;
  const send = vi.fn();
  const frame = {
    editorArena: send,
    setMode: vi.fn(),
    project: () =>
      new Promise((done) => {
        resolve = done;
      }),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    close = arena.close;
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  act(() => close());
  await act(async () => resolve([3, 0, 8]));
  expect(send).toHaveBeenLastCalledWith({
    phase: 'close',
    layout: [expect.objectContaining({ enemy: 'slime', position: [3, 0, 8] })],
  });
});

it('keeps the arena open when a retained placement is removed before a pending close finishes', async () => {
  let resolve!: (position: [number, number, number]) => void;
  let close!: () => void;
  const send = vi.fn();
  const frame = {
    editorArena: send,
    setMode: vi.fn(),
    project: vi
      .fn()
      .mockResolvedValueOnce([1, 0, 2])
      .mockImplementationOnce(() => new Promise((done) => (resolve = done))),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    close = arena.close;
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  await screen.findByRole('button', { name: 'Remove Slime (1, 0, 2)' });
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  act(() => close());
  fireEvent.click(screen.getByRole('button', { name: 'Remove Slime (1, 0, 2)' }));
  await act(async () => resolve([3, 0, 8]));
  expect(send).toHaveBeenLastCalledWith({
    phase: 'edit',
    layout: [expect.objectContaining({ enemy: 'slime', position: [3, 0, 8] })],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(send).toHaveBeenLastCalledWith({
    phase: 'play',
    layout: [expect.objectContaining({ enemy: 'slime', position: [3, 0, 8] })],
  });
});

it('enters and closes arena editing when removing a retained placement without a palette selection', async () => {
  let close!: () => void;
  const send = vi.fn();
  const setMode = vi.fn();
  const setPlaying = vi.fn();
  const frame = {
    editorArena: send,
    setMode,
    project: vi.fn().mockResolvedValue([3, 0, 8]),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', setPlaying);
    close = arena.close;
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  await screen.findByRole('button', { name: 'Remove Slime (3, 0, 8)' });
  act(() => close());
  setMode.mockClear();
  setPlaying.mockClear();
  send.mockClear();

  fireEvent.click(screen.getByRole('button', { name: 'Remove Slime (3, 0, 8)' }));
  expect(setMode).toHaveBeenCalledWith('edit');
  expect(setPlaying).toHaveBeenCalledWith(false);
  expect(send).toHaveBeenLastCalledWith({ phase: 'edit', layout: [] });
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(send).toHaveBeenLastCalledWith({ phase: 'play', layout: [] });
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  act(() => close());
  expect(send).toHaveBeenLastCalledWith({ phase: 'close', layout: [] });
});

it('switches the app gamepad between arena play and editor or pause controls', () => {
  const setPlayMode = vi.spyOn(gamepad, 'setPlayMode');
  const frame = { editorArena: vi.fn(), setMode: vi.fn() } as unknown as GameFrameController;
  function Harness({ menuOpen }: { menuOpen: boolean }) {
    const arena = useArena(frame, 'game', vi.fn(), menuOpen);
    return <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />;
  }
  const view = render(<Harness menuOpen={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(setPlayMode).toHaveBeenLastCalledWith(true);
  view.rerender(<Harness menuOpen />);
  expect(setPlayMode).toHaveBeenLastCalledWith(false);
  view.rerender(<Harness menuOpen={false} />);
  expect(setPlayMode).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(setPlayMode).toHaveBeenLastCalledWith(false);
  view.unmount();
  expect(setPlayMode).toHaveBeenLastCalledWith(false);
  setPlayMode.mockRestore();
});

it('restores app gamepad controls when an active arena closes or unmounts', () => {
  const setPlayMode = vi.spyOn(gamepad, 'setPlayMode');
  const frame = { editorArena: vi.fn(), setMode: vi.fn() } as unknown as GameFrameController;
  let close!: () => void;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    close = arena.close;
    return <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />;
  }
  const view = render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(setPlayMode).toHaveBeenLastCalledWith(true);
  act(() => close());
  expect(setPlayMode).toHaveBeenLastCalledWith(false);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(setPlayMode).toHaveBeenLastCalledWith(true);
  view.unmount();
  expect(setPlayMode).toHaveBeenLastCalledWith(false);
  setPlayMode.mockRestore();
});

it('recovers a failed play, ignores stale failures, and reports a failed reset without losing the layout', async () => {
  let receive!: (failure: { phase: 'edit' | 'play' | 'reset' | 'close'; operationId: string; message: string }) => void;
  let sequence = 0;
  const send = vi.fn(() => `arena-${++sequence}`);
  const setMode = vi.fn();
  const setPlaying = vi.fn();
  const frame = {
    editorArena: send,
    onArenaError: vi.fn((callback) => {
      receive = callback;
      return vi.fn();
    }),
    setMode,
    project: vi.fn().mockResolvedValue([3, 0, 8]),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', setPlaying);
    return (
      <>
        <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />
        <ArenaSurface arena={arena} />
      </>
    );
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.pointerUp(screen.getByLabelText('Arena placement'), { button: 0 });
  await screen.findByRole('button', { name: 'Remove Slime (3, 0, 8)' });
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  const firstPlay = send.mock.results.at(-1)!.value as string;
  act(() => receive({ phase: 'play', operationId: firstPlay, message: 'failed' }));
  expect(setMode).toHaveBeenLastCalledWith('edit');
  expect(setPlaying).toHaveBeenLastCalledWith(false);
  expect(screen.getByRole('alert')).toHaveTextContent('Could not start the arena');
  expect(screen.getByRole('button', { name: 'Remove Slime (3, 0, 8)' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  const secondPlay = send.mock.results.at(-1)!.value as string;
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  setMode.mockClear();
  act(() => receive({ phase: 'play', operationId: firstPlay, message: 'late' }));
  expect(setMode).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();

  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  const reset = send.mock.results.at(-1)!.value as string;
  act(() => receive({ phase: 'play', operationId: secondPlay, message: 'late' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  act(() => receive({ phase: 'reset', operationId: reset, message: 'failed' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Could not reset the arena');
  expect(screen.getByRole('button', { name: 'Remove Slime (3, 0, 8)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
});

it('reports a failed reset sent while closing a playtest and ignores it after reopening', () => {
  let receive!: (failure: { phase: 'edit' | 'play' | 'reset' | 'close'; operationId: string; message: string }) => void;
  let close!: () => void;
  let sequence = 0;
  const send = vi.fn(() => `arena-${++sequence}`);
  const frame = {
    editorArena: send,
    onArenaError: vi.fn((callback) => {
      receive = callback;
      return vi.fn();
    }),
    setMode: vi.fn(),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    close = arena.close;
    return <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} />;
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  act(() => close());
  const reset = send.mock.results.at(-2)!.value as string;
  act(() => receive({ phase: 'reset', operationId: reset, message: 'failed' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Could not reset the arena');

  fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  act(() => receive({ phase: 'reset', operationId: reset, message: 'late' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each(['reset', 'close'] as const)('notifies about a failed %s after the arena panel unmounts', (phase) => {
  let receive!: (failure: { phase: 'edit' | 'play' | 'reset' | 'close'; operationId: string; message: string }) => void;
  let sequence = 0;
  const send = vi.fn(() => `arena-${++sequence}`);
  const toast = vi.spyOn(notify, 'pushToast').mockImplementation(() => undefined);
  const frame = {
    editorArena: send,
    onArenaError: vi.fn((callback) => {
      receive = callback;
      return vi.fn();
    }),
    setMode: vi.fn(),
  } as unknown as GameFrameController;
  function Harness() {
    const [panelOpen, setPanelOpen] = useState(true);
    const arena = useArena(frame, 'game', vi.fn());
    return (
      <>
        <button
          onClick={() => {
            arena.close();
            setPanelOpen(false);
          }}
        >
          Close panel
        </button>
        <button onClick={() => setPanelOpen(true)}>Open panel</button>
        {panelOpen ? <ArenaPanel arena={arena} disabled={false} enemies={[{ id: 'slime', label: 'Slime' }]} /> : null}
      </>
    );
  }
  try {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByRole('button', { name: 'Slime' })).not.toBeInTheDocument();
    const operationId = send.mock.results.at(phase === 'reset' ? -2 : -1)!.value as string;
    act(() => receive({ phase, operationId, message: 'failed' }));
    const expected = `Could not ${phase} the arena. Try again.`;
    expect(toast).toHaveBeenCalledExactlyOnceWith(expected);
    fireEvent.click(screen.getByRole('button', { name: 'Open panel' }));
    expect(screen.getByRole('alert')).toHaveTextContent(expected);
    fireEvent.click(screen.getByRole('button', { name: 'Slime' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
    act(() => receive({ phase, operationId, message: 'late' }));
    expect(toast).toHaveBeenCalledTimes(1);
  } finally {
    toast.mockRestore();
  }
});
