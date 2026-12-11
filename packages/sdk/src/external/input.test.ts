import { expect, it, vi } from 'vitest';
import { createCounterGame } from '../test/fixtures/counter-game.js';
import { createExternalInput } from './input.js';

it('delivers each pointer look delta even when adjacent deltas match', () => {
  const look = vi.fn();
  const manifest = { ...createCounterGame().module.manifest, inputs: { actions: { look: 'stick' as const } } };
  const input = createExternalInput(
    manifest,
    {
      bindings: { look },
      disableNativeReaders: () => () => {},
      release: vi.fn(),
    },
    undefined,
    () => 0,
  );
  const frame = { playerIndex: 0, tick: 1, source: 'pointer' as const, actions: { look: { x: 5, y: 0 } } };
  input.accept(frame);
  input.accept({ ...frame, tick: 2 });
  expect(look).toHaveBeenCalledTimes(2);
  expect(look).toHaveBeenLastCalledWith({ x: 5, y: 0 }, 0);
});
