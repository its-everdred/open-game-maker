import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EditorPicker } from './EditorPicker';

vi.mock('./AudioPreview', () => ({
  AudioPreview: ({ candidates, onChoose }: { candidates: { title: string }[]; onChoose(value: unknown): void }) => (
    <button onClick={() => onChoose(candidates[1])}>{candidates[1]?.title}</button>
  ),
}));
vi.mock('./AnimationPreview', () => ({
  AnimationPreview: ({ clips, onClipSelect }: { clips: { name: string }[]; onClipSelect(index: number): void }) => (
    <button onClick={() => onClipSelect(1)}>{clips[1]?.name}</button>
  ),
}));

const assets = [
  { id: 'a', title: 'First', source: '/a', pack: 'Pack', license: 'CC0', duration: 1, clip: 'idle' },
  { id: 'b', title: 'Second', source: '/b', pack: 'Pack', license: 'CC0', duration: 2, clip: 'attack' },
];

describe('editor picker', () => {
  it.each(['music', 'animation'] as const)('commits the selected %s only on swap', (kind) => {
    const swap = vi.fn();
    render(
      <EditorPicker
        title="Slot"
        kind={kind}
        assets={assets}
        current={{ id: 'a', clip: 'idle' }}
        onAdd={vi.fn()}
        onUndo={vi.fn()}
        onSwap={swap}
      />,
    );
    expect(screen.getByRole('button', { name: 'Swap to First' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: kind === 'music' ? 'Second' : 'attack' }));
    expect(swap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Swap to Second' }));
    expect(swap).toHaveBeenCalledWith({ id: 'b', clip: 'attack' });
  });

  it('preserves the clip when two animations share a catalogue card', () => {
    const swap = vi.fn();
    const clips = [assets[0]!, { ...assets[1]!, id: 'a' }];
    render(
      <EditorPicker
        title="Attack"
        kind="animation"
        assets={clips}
        current={{ id: 'a', clip: 'idle' }}
        onAdd={vi.fn()}
        onUndo={vi.fn()}
        onSwap={swap}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'attack' }));
    fireEvent.click(screen.getByRole('button', { name: 'Swap to Second' }));
    expect(swap).toHaveBeenCalledWith({ id: 'a', clip: 'attack' });
  });
});
