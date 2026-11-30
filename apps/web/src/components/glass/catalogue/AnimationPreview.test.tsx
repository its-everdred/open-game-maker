import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AnimationPreview } from './AnimationPreview';

const stages = vi.hoisted(() => ({
  instances: [] as Array<{
    load: ReturnType<typeof vi.fn>;
    render: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }>,
}));
vi.mock('./animation-stage', () => ({
  AnimationStage: class {
    load = vi.fn().mockResolvedValue(undefined);
    render = vi.fn();
    dispose = vi.fn();
    constructor() {
      stages.instances.push(this);
    }
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  stages.instances.length = 0;
});

it('sends the same playhead to both views and releases them on unmount', () => {
  let callback: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    callback = next;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const clips = [
    { name: 'Attack', duration_s: 2 },
    { name: 'Roll', duration_s: 1, source: '/other.glb' },
  ];
  const view = render(<AnimationPreview source="/rig.glb" rigSource="/hero.glb" clips={clips} />);
  fireEvent.click(screen.getByRole('button', { name: 'Game hero rig' }));
  fireEvent.click(screen.getByRole('button', { name: 'Compare two' }));
  const pair = stages.instances.slice(-2);
  expect(pair.map((stage) => stage.load.mock.calls[0])).toEqual([
    ['/rig.glb', 'Attack', '/hero.glb'],
    ['/other.glb', 'Roll', '/hero.glb'],
  ]);
  act(() => {
    callback(1000);
    callback(1500);
  });
  expect(pair[0]!.render).toHaveBeenLastCalledWith(0.5, true);
  expect(pair[1]!.render).toHaveBeenLastCalledWith(0.5, true);
  const count = stages.instances.length;
  fireEvent.click(screen.getByRole('button', { name: 'Loop' }));
  act(() => callback(2000));
  expect(stages.instances).toHaveLength(count);
  expect(pair[0]!.render).toHaveBeenLastCalledWith(1, false);
  expect(pair[1]!.render).toHaveBeenLastCalledWith(1, false);
  view.unmount();
  expect(pair.every((stage) => stage.dispose.mock.calls.length === 1)).toBe(true);
});
