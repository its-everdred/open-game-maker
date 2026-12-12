import { describe, expect, it, vi } from 'vitest';
import { MAX_PLAYERS } from '@ogm/contracts/input';

import { GamepadPoller } from './gamepad.js';

function pad(index: number, buttons: number[], axes = [0, 0, 0, 0]): Gamepad {
  return {
    id: `pad-${index}`,
    index,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes,
    buttons: Array.from({ length: 16 }, (_, button) => ({
      pressed: (buttons[button] ?? 0) > 0,
      touched: (buttons[button] ?? 0) > 0,
      value: buttons[button] ?? 0,
    })),
    vibrationActuator: null,
  } as unknown as Gamepad;
}

describe('GamepadPoller', () => {
  it('claims pads in order and maps declared actions', () => {
    let pads: (Gamepad | null)[] = [pad(3, [1])];
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 10 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);

    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, source: 'gamepad', actions: { move: { x: 0, y: 0 }, jump: true } }),
    );

    pads = [pad(3, [1]), pad(7, [0, 1])];
    poller.poll(20);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ playerIndex: 1 }));
  });

  it('applies a dead zone and emits unchanged state only as a keepalive', () => {
    let now = 0;
    let current = pad(0, [1], [0.1, 0.1, 0, 0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => now });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);

    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 0 }, jump: true } }));
    frames.mockClear();
    current = pad(0, [1], [0.5, 0, 0, 0]);
    now = 20;
    poller.poll();
    expect(frames).toHaveBeenCalledTimes(1);
    frames.mockClear();
    now = 200;
    poller.poll();
    expect(frames).not.toHaveBeenCalled();
    now = 300;
    poller.poll();
    expect(frames).toHaveBeenCalledTimes(1);
  });

  it('releases the old action when a control set changes', () => {
    const frames = vi.fn();
    let current = pad(0, [1]);
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping(undefined, { attack: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMapping(undefined, { talk: 'button' });
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { attack: false } }));
    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { talk: false } }));
    current = pad(0, [0]);
    poller.poll(20);
    current = pad(0, [1]);
    poller.poll(30);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { talk: true } }));
  });

  it('cancels held input when a different control set has identical mappings', () => {
    const frames = vi.fn();
    let current = pad(0, [1]);
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping(undefined, { confirm: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMapping(undefined, { confirm: 'button' }, true);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ cancelPending: true, actions: { confirm: false } }),
    );
    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { confirm: false } }));
    current = pad(0, [0]);
    poller.poll(20);
    current = pad(0, [1]);
    poller.poll(30);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { confirm: true } }));
  });

  it('uses B for a named menu back binding and does not treat X as back', () => {
    let current = pad(0, [0, 1, 0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping({ confirm: 'a', back: 'b' }, { confirm: 'button', back: 'button' });
    poller.onFrame(frames);
    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { confirm: false, back: true } }));
    current = pad(0, [0, 0, 1]);
    poller.poll(20);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { confirm: false, back: false } }));
  });

  it('releases gameplay actions on edit and waits for physical release before playing again', () => {
    let current = pad(0, [1]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ jump: 'a' }, { jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMode('edit');
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ cancelPending: true, actions: { jump: false } }));
    poller.setMode('play');
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: false } }));
    current = pad(0, [0]);
    poller.poll(3);
    current = pad(0, [1]);
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: true } }));
  });

  it('exposes snapshots instead of frames in edit mode', () => {
    const frames = vi.fn();
    const snapshots = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [pad(0, [1])], now: () => 1 });
    poller.setMapping({ jump: 'a' }, { jump: 'button' });
    poller.setMode('edit');
    poller.onFrame(frames);
    poller.onPadSnapshot(snapshots);
    poller.poll();
    expect(frames).not.toHaveBeenCalled();
    expect(snapshots).toHaveBeenCalledWith(expect.objectContaining({ playerIndex: 0 }));
  });

  it('releases held gamepad actions when the editor suspends play', () => {
    let current = pad(0, [1], [0.8, 0, 0, 0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
    poller.setMode('edit');
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ cancelPending: true, actions: { move: { x: 0, y: 0 }, jump: false } }),
    );
    frames.mockClear();
    poller.poll(20);
    expect(frames).not.toHaveBeenCalled();
    poller.setMode('play');
    poller.poll(30);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0, y: 0 }, jump: false } }),
    );
    current = pad(0, [0]);
    poller.poll(40);
    current = pad(0, [1], [0.8, 0, 0, 0]);
    poller.poll(50);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
  });

  it('waits for controls first pressed in edit mode to be released before play', () => {
    let current = pad(0, [1]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    current = pad(0, [0]);
    poller.poll(20);
    poller.setMode('edit');
    current = pad(0, [1], [0.8, 0, 0, 0]);
    poller.poll(30);
    poller.setMode('play');
    poller.poll(40);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0, y: 0 }, jump: false } }),
    );
    current = pad(0, [0]);
    poller.poll(50);
    current = pad(0, [1], [0.8, 0, 0, 0]);
    poller.poll(60);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
  });

  it('keeps a partially pressed analog trigger blocked until it is released', () => {
    let current = pad(0, [1]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping({ throttle: 'lt' }, { throttle: 'axis' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMode('edit');
    const buttons = [...pad(0, [0]).buttons];
    buttons[6] = { pressed: false, touched: true, value: 0.4 };
    current = { ...pad(0, [0]), buttons };
    poller.poll(20);
    poller.setMode('play');
    poller.poll(30);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { throttle: 0 } }));
    current = pad(0, [0]);
    poller.poll(40);
    current = { ...pad(0, [0]), buttons };
    poller.poll(50);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { throttle: 0.4 } }));
  });

  it('blocks an unclaimed controller stick held when returning from edit mode', () => {
    let current = pad(0, [0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 10 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);
    poller.setMode('edit');
    current = pad(0, [0], [0.8, 0, 0, 0]);
    poller.poll(20);
    poller.setMode('play');
    current = pad(0, [1], [0.8, 0, 0, 0]);
    poller.poll(30);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 0 }, jump: true } }));
    current = pad(0, [0]);
    poller.poll(40);
    current = pad(0, [1], [0.8, 0, 0, 0]);
    poller.poll(50);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
  });

  it('does not carry a button first pressed in edit mode into play', () => {
    let current = pad(0, [0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ jump: 'a' }, { jump: 'button' });
    poller.onFrame(frames);
    poller.setMode('edit');
    poller.poll();
    current = pad(0, [1]);
    poller.poll(2);
    poller.setMode('play');
    poller.poll(3);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: false } }));
    current = pad(0, [0]);
    poller.poll(4);
    current = pad(0, [1]);
    poller.poll(5);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: true } }));
  });

  it('suppresses a held button on a controller connected just before play', () => {
    let pads: Gamepad[] = [];
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 1 });
    poller.setMapping({ jump: 'a' }, { jump: 'button' });
    poller.onFrame(frames);
    poller.setMode('edit');
    pads = [pad(2, [1])];
    poller.setMode('play'); // No edit-mode poll has claimed this newly connected controller.
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: false } }));
    pads = [pad(2, [0])];
    poller.poll(3);
    pads = [pad(2, [1])];
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: true } }));
  });

  it('suppresses editor-held controls added by the gameplay layout after Play', () => {
    let current = pad(0, [1, 0, 1], [0.8, 0, 0, 0]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ confirm: 'a' }, { confirm: 'button' });
    poller.onFrame(frames);
    poller.setMode('edit');
    poller.poll();
    poller.setMode('play');
    poller.poll(2);

    poller.setMapping({ move: 'leftStick', attack: 'x' }, { move: 'stick', attack: 'button' }, true);
    poller.poll(3);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0, y: 0 }, attack: false } }),
    );

    current = pad(0, []);
    poller.poll(4);
    current = pad(0, [0, 0, 1], [0.8, 0, 0, 0]);
    poller.poll(5);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ actions: { move: { x: 0.8, y: 0 }, attack: true } }),
    );
  });

  it('waits for both stick axes to return to neutral across a layout change', () => {
    let current = pad(0, [1]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ steer: 'leftStick' }, { steer: 'axis' });
    poller.onFrame(frames);
    poller.setMode('edit');
    poller.poll();

    current = pad(0, [], [0, 0.8, 0, 0]);
    poller.setMode('play');
    poller.poll(2);
    poller.setMapping({ move: 'leftStick' }, { move: 'stick' }, true);
    poller.poll(3);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 0 } } }));

    current = pad(0, []);
    poller.poll(4);
    current = pad(0, [], [0, 0.8, 0, 0]);
    poller.poll(5);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 0.8 } } }));
  });

  it('keeps opposing D-pad buttons blocked until both are released', () => {
    const directions = Array<number>(16).fill(0);
    directions[12] = 1;
    directions[13] = 1;
    let current = pad(0, directions);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ move: 'dpad' }, { move: 'stick' });
    poller.onFrame(frames);
    poller.setMode('edit');
    poller.poll();

    poller.setMode('play');
    directions[12] = 0;
    current = pad(0, directions);
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 0 } } }));

    current = pad(0, []);
    poller.poll(3);
    current = pad(0, directions);
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { move: { x: 0, y: 1 } } }));
  });

  it('blocks a held stick on an unclaimed controller when a player slot opens', () => {
    const occupied = Array.from({ length: MAX_PLAYERS }, (_, index) => pad(index + 1, [1]));
    const waitingIndex = MAX_PLAYERS + 1;
    let pads = occupied;
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 1 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMode('edit');
    pads = [...pads, pad(waitingIndex, [], [0.8, 0, 0, 0])];
    poller.setMode('play');

    pads = [...occupied.slice(1), pad(waitingIndex, [1], [0.8, 0, 0, 0])];
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, actions: { move: { x: 0, y: 0 }, jump: true } }),
    );
    pads = [...occupied.slice(1), pad(waitingIndex, [1])];
    poller.poll(3);
    pads = [...occupied.slice(1), pad(waitingIndex, [1], [0.8, 0, 0, 0])];
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
  });

  it('unblocks a horizontal axis when its horizontal input is released', () => {
    let current = pad(0, [1], [0, 0, 0.8, 0.8]);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ steer: 'rightStick', jump: 'a' }, { steer: 'axis', jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMode('edit');
    poller.setMode('play');

    current = pad(0, [1], [0, 0, 0, 0.8]);
    poller.poll(2);
    current = pad(0, [1], [0, 0, 0.6, 0.8]);
    poller.poll(3);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { steer: 0.6, jump: false } }));
  });

  it('observes a stick release from an unclaimed controller', () => {
    const occupied = Array.from({ length: MAX_PLAYERS }, (_, index) => pad(index, [1]));
    const waiting = MAX_PLAYERS;
    let pads = occupied;
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 1 });
    poller.setMapping({ move: 'leftStick', jump: 'a' }, { move: 'stick', jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    poller.setMode('edit');
    pads = [...occupied, pad(waiting, [], [0.8, 0, 0, 0])];
    poller.setMode('play');

    pads = [...occupied, pad(waiting, [])];
    poller.poll(2);
    pads = [...occupied.slice(1), pad(waiting, [1], [0.8, 0, 0, 0])];
    poller.poll(3);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, actions: { move: { x: 0.8, y: 0 }, jump: true } }),
    );
  });

  it('blocks held sticks and axes on an unclaimed controller until they are released', () => {
    let pads: Gamepad[] = [];
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 1 });
    poller.setMapping(
      { move: 'leftStick', steer: 'rightStick', jump: 'a' },
      {
        move: 'stick',
        steer: 'axis',
        jump: 'button',
      },
    );
    poller.onFrame(frames);
    poller.setMode('edit');
    pads = [pad(3, [], [0.5, -0.5, 0.6, 0])];
    poller.poll(); // The held stick alone does not claim the controller.
    poller.setMode('play');
    pads = [pad(3, [1], [0.5, -0.5, 0.6, 0])];
    poller.poll(2); // A claims it, but the held sticks must remain neutral.
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, actions: { move: { x: 0, y: 0 }, steer: 0, jump: true } }),
    );
    pads = [pad(3, [1])];
    poller.poll(3);
    pads = [pad(3, [1], [0.5, -0.5, 0.6, 0])];
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 0, actions: { move: { x: 0.5, y: -0.5 }, steer: 0.6, jump: true } }),
    );

    // A disconnected, unclaimed pad must not leave blocked bindings on its reused device index.
    poller.setMode('edit');
    pads = [pad(3, [1]), pad(7, [], [0.5, 0, 0, 0])];
    poller.setMode('play');
    pads = [pad(3, [1])];
    poller.poll(5);
    pads = [pad(3, [1]), pad(7, [1], [0.5, 0, 0, 0])];
    poller.poll(6);
    expect(frames).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerIndex: 1, actions: { move: { x: 0.5, y: 0 }, steer: 0, jump: true } }),
    );
  });

  it('keeps a partially depressed analog trigger blocked until its value returns to zero', () => {
    const withTrigger = (value: number) => {
      const controller = pad(0, [1, 0, 0, 0, 0, 0, value]);
      Object.assign(controller.buttons[6]!, { pressed: false });
      return controller;
    };
    let current = withTrigger(0.25);
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => [current], now: () => 1 });
    poller.setMapping({ throttle: 'lt', jump: 'a' }, { throttle: 'axis', jump: 'button' });
    poller.onFrame(frames);
    poller.setMode('edit');
    poller.poll();
    poller.setMode('play');
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { throttle: 0, jump: false } }));
    current = withTrigger(0);
    poller.poll(3);
    current = withTrigger(0.25);
    poller.poll(4);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { throttle: 0.25, jump: false } }));
  });

  it('releases a player claim when its controller disconnects', () => {
    let pads: Gamepad[] = [pad(3, [1])];
    const frames = vi.fn();
    const poller = new GamepadPoller({ getGamepads: () => pads, now: () => 1 });
    poller.setMapping({ jump: 'a' }, { jump: 'button' });
    poller.onFrame(frames);
    poller.poll();
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ playerIndex: 0 }));

    pads = [];
    poller.poll(2);
    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ playerIndex: 0, actions: { jump: false } }));
    pads = [pad(7, [1])];
    poller.poll(3);

    expect(frames).toHaveBeenLastCalledWith(expect.objectContaining({ playerIndex: 0 }));
  });
});
