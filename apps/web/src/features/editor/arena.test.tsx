import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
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
  const layout = send.mock.lastCall![0].layout;
  expect(layout).toEqual([{ id: expect.any(String), enemy: 'slime', position: [12, 0, -4], data: { hp: 17 } }]);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(send).toHaveBeenLastCalledWith({ phase: 'play', layout });
  expect(setMode).toHaveBeenLastCalledWith('play');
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
  const frame = {
    editorArena: send,
    setMode: vi.fn(),
    project: vi.fn().mockResolvedValue([1, 0, 1]),
  } as unknown as GameFrameController;
  function Harness() {
    const arena = useArena(frame, 'game', vi.fn());
    return (
      <>
        <ArenaPanel
          arena={arena}
          disabled={false}
          enemies={[{ id: 'slime', label: 'Slime', data: 'x'.repeat(262144) }]}
        />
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
