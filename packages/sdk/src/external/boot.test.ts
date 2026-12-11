import type { ActionValue, Envelope, HostToGame } from '@ogm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bootExternalGame, type ExternalGameAdapter } from './index.js';
import { createCounterGame } from '../test/fixtures/counter-game.js';

const bridge = vi.hoisted(() => ({
  onMessage: undefined as ((message: Envelope<string, unknown>) => void) | undefined,
  send: vi.fn(),
  close: vi.fn(),
}));

vi.mock('@ogm/iframe-bridge', () => ({
  openGameBridge: vi.fn((options: { onMessage: (message: Envelope<string, unknown>) => void }) => {
    bridge.onMessage = options.onMessage;
    return {
      ready: Promise.resolve(),
      send: bridge.send,
      close: bridge.close,
      request: vi.fn(),
      stats: () => ({ dropped: { tooLarge: 0, rateLimited: 0, invalid: 0 }, sent: 0, received: 0 }),
    };
  }),
}));

let nextId = 0;
function message<T extends HostToGame['t']>(t: T, payload: Extract<HostToGame, { t: T }>['payload']) {
  bridge.onMessage!({ v: 1, id: `host-${++nextId}`, t, payload });
}

function adapter() {
  const restoreNative = vi.fn();
  const action = vi.fn<(value: ActionValue, player: number) => void>();
  const start = vi.fn<(value: ActionValue, player: number) => void>();
  const engine: ExternalGameAdapter = {
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    dispose: vi.fn(),
    input: {
      disableNativeReaders: vi.fn(() => restoreNative),
      bindings: { go: action, start },
      release: vi.fn(),
      pauseAction: 'start',
    },
  };
  return { engine, action, start, restoreNative };
}

function manifest() {
  return {
    ...createCounterGame().module.manifest,
    inputs: { actions: { go: 'button' as const, start: 'button' as const } },
    saves: false,
  };
}

async function launch(
  engine: ExternalGameAdapter,
  startupHold = false,
  declared = manifest(),
  canvas?: HTMLCanvasElement,
  capabilities: string[] = ['host.pause', 'host.menuResume'],
) {
  const pending = bootExternalGame({
    manifest: declared,
    adapter: engine,
    build: 'test',
    hostOrigin: 'https://app.test',
    canvas,
  });
  await vi.waitFor(() => expect(bridge.onMessage).toBeTypeOf('function'));
  message('hello', {
    protocol: 1,
    capabilities,
    mode: 'edit',
    build: 'test',
    playerIndex: 0,
    ...(startupHold ? { startupHold: true } : {}),
  });
  return pending;
}

beforeEach(() => {
  bridge.onMessage = undefined;
  bridge.send.mockClear();
  bridge.close.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('external game scaffold', () => {
  it('announces an empty editor and signals the first frame only when the game draws', async () => {
    const { engine, restoreNative } = adapter();
    const runtime = await launch(engine);
    const ready = bridge.send.mock.calls.find(([envelope]) => envelope.t === 'ready')?.[0].payload;
    expect(ready.manifest.capabilities).toContain('external-game');
    expect(ready.manifest.palette).toEqual({ categories: [], items: [] });
    expect(ready.manifest.tools).toEqual([]);
    expect(ready.manifest.controls).toEqual([]);
    expect(runtime.hooks.ready).toBe(false);
    expect(bridge.send.mock.calls.some(([envelope]) => envelope.t === 'load.frame' || envelope.t === 'load.done')).toBe(
      false,
    );
    expect(engine.input.disableNativeReaders).toHaveBeenCalledOnce();
    expect(engine.start).toHaveBeenCalledOnce();
    const context = vi.mocked(engine.start).mock.calls[0]![0];
    context.firstFrame();
    context.firstFrame();
    expect(runtime.hooks.ready).toBe(true);
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'load.frame')).toHaveLength(1);
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'load.done')).toHaveLength(1);
    runtime.dispose();
    expect(restoreNative).toHaveBeenCalledOnce();
    expect(engine.dispose).toHaveBeenCalledOnce();
  });

  it('maps host input once, reserves Start for host pause, and releases controls on pause', async () => {
    const { engine, action } = adapter();
    const runtime = await launch(engine);
    const frame = (actions: Record<string, ActionValue>) => {
      message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions });
      runtime.clock.advance(20);
    };
    frame({ go: true, start: true });
    frame({ go: true, start: true });
    expect(action).toHaveBeenCalledExactlyOnceWith(true, 0);
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'host.pause')).toHaveLength(1);
    message('lifecycle.pause', {});
    expect(engine.input.release).toHaveBeenCalledOnce();
    expect(engine.pause).toHaveBeenCalledOnce();
    frame({ go: true, start: true });
    expect(action).toHaveBeenCalledOnce();
    message('lifecycle.resume', {});
    runtime.clock.advance(20); // The SDK emits an empty frame before the held gamepad's next update.
    frame({ start: true });
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'host.pause')).toHaveLength(1);
    frame({ start: false });
    frame({ start: true });
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'host.pause')).toHaveLength(2);
    runtime.dispose();
  });

  it('waits for the startup hold to end before starting the external engine', async () => {
    const { engine } = adapter();
    engine.settings = vi.fn();
    engine.viewport = vi.fn();
    const runtime = await launch(engine, true);
    message('settings', { mute: false, volume: 1, textScale: 1, reduceMotion: false });
    message('viewport', {
      w: 640,
      h: 480,
      dpr: 1,
      orientation: 'landscape',
      safe: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    expect(engine.start).not.toHaveBeenCalled();
    expect(engine.settings).not.toHaveBeenCalled();
    expect(engine.viewport).not.toHaveBeenCalled();
    message('lifecycle.resume', {});
    expect(engine.start).toHaveBeenCalledOnce();
    expect(engine.settings).toHaveBeenCalledOnce();
    expect(engine.viewport).toHaveBeenCalledOnce();
    expect(engine.resume).not.toHaveBeenCalled();
    runtime.dispose();
  });

  it('disables a native reader before startup and restores it after disposal', async () => {
    const { engine, action } = adapter();
    let nativeReader = true;
    engine.input.disableNativeReaders = () => {
      nativeReader = false;
      return () => {
        nativeReader = true;
      };
    };
    engine.start = () => {
      expect(nativeReader).toBe(false);
    };
    const runtime = await launch(engine);
    message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { go: true } });
    if (nativeReader) action(true, 0);
    runtime.clock.advance(20);
    expect(action).toHaveBeenCalledExactlyOnceWith(true, 0);
    runtime.dispose();
    expect(nativeReader).toBe(true);
  });

  it('does not write a placeholder save when a game without saves pauses', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { go: true } });
    runtime.clock.advance(20);
    message('lifecycle.pause', {});
    expect(bridge.send.mock.calls.some(([item]) => item.t === 'save.write')).toBe(false);
    runtime.dispose();
  });

  it('clears a held Start latch when its gamepad disconnects during pause', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    const press = () => {
      message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { start: true } });
      runtime.clock.advance(20);
    };
    press();
    message('lifecycle.pause', {});
    message('input.frame', { playerIndex: 0, tick: 2, source: 'gamepad', actions: { start: false } });
    message('lifecycle.resume', {});
    press();
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(2);
    runtime.dispose();
  });

  it('exposes the external simulation probe without enabling snapshots', async () => {
    const { engine } = adapter();
    engine.state = () => ({ simulationTick: 42 });
    const runtime = await launch(engine);
    const ready = bridge.send.mock.calls.find(([item]) => item.t === 'ready')?.[0].payload;
    expect(ready.manifest.capabilities).toContain('external-state-probe');
    expect(runtime.instance.serialize().data).toEqual({ simulationTick: 42 });
    expect(runtime.instance.canSaveNow!()).toBe(false);
    runtime.dispose();
  });

  it('exposes an external simulation that keeps moving while the SDK clock is paused', async () => {
    const { engine } = adapter();
    let simulationTick = 0;
    engine.state = () => ({ simulationTick });
    engine.pause = () => {}; // An incorrect adapter that leaves its external loop running.
    const runtime = await launch(engine);
    message('lifecycle.pause', {});
    const before = runtime.instance.serialize().data;
    simulationTick += 1;
    const after = runtime.instance.serialize().data;
    expect(after).not.toEqual(before);
    runtime.dispose();
  });

  it('refuses to claim snapshots when the game has no save support', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    message('save.capture', {});
    expect(
      bridge.send.mock.calls.some(([item]) => item.t === 'error' && item.payload.code === 'save_unavailable'),
    ).toBe(true);
    message('save.restore', { saveSchemaVersion: 1, data: null });
    expect(
      bridge.send.mock.calls.some(([item]) => item.t === 'error' && item.payload.code === 'save_unsupported'),
    ).toBe(true);
    runtime.dispose();
  });

  it('delivers Start to the game after the host menu closes and releases it', async () => {
    const { engine, start } = adapter();
    const runtime = await launch(engine);
    window.dispatchEvent(new Event('gm-menu-resume'));
    expect(start).toHaveBeenCalledExactlyOnceWith(true, 0);
    for (let i = 0; i < 8; i++) runtime.clock.advance(20);
    expect(start).toHaveBeenLastCalledWith(false, 0);
    window.dispatchEvent(new Event('gm-menu-resume'));
    runtime.dispose();
    expect(start).toHaveBeenLastCalledWith(false, 0);
  });

  it('passes Start directly when the host cannot signal menu resume', async () => {
    const { engine, start } = adapter();
    const runtime = await launch(engine, false, manifest(), undefined, ['host.pause']);
    message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { start: true } });
    runtime.clock.advance(20);
    expect(start).toHaveBeenCalledExactlyOnceWith(true, 0);
    expect(bridge.send.mock.calls.some(([item]) => item.t === 'host.pause')).toBe(false);
    runtime.dispose();
  });

  it('does not reopen pause when Start is released and pressed again inside the host menu', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    const sendStart = (held: boolean) =>
      message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { start: held } });
    sendStart(true);
    runtime.clock.advance(20);
    message('lifecycle.pause', {});
    sendStart(false);
    sendStart(true);
    message('lifecycle.resume', {});
    sendStart(true);
    runtime.clock.advance(20);
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(1);
    runtime.dispose();
  });

  it('keeps a repeated keyboard Start held across pause until keyup', async () => {
    const { engine } = adapter();
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    const runtime = await launch(engine, false, { ...manifest(), controlBindings: { Enter: 'start' } }, canvas);
    const key = (type: string, repeat = false) =>
      canvas.dispatchEvent(new KeyboardEvent(type, { code: 'Enter', bubbles: true, repeat }));
    key('keydown');
    runtime.clock.advance(20);
    message('lifecycle.pause', {});
    message('lifecycle.resume', {});
    runtime.clock.advance(20);
    window.dispatchEvent(new Event('blur'));
    key('keydown', true);
    runtime.clock.advance(20);
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(1);
    key('keyup');
    runtime.clock.advance(20);
    key('keydown');
    runtime.clock.advance(20);
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(2);
    runtime.dispose();
    canvas.remove();
  });

  it('waits for async initialization after a visible frame before reporting ready', async () => {
    const { engine } = adapter();
    let finish!: () => void;
    engine.start = (context) => {
      context.firstFrame();
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    };
    const runtime = await launch(engine);
    expect(runtime.hooks.ready).toBe(false);
    expect(bridge.send.mock.calls.some(([item]) => item.t === 'load.frame')).toBe(false);
    finish();
    await vi.waitFor(() => expect(runtime.hooks.ready).toBe(true));
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'load.frame')).toHaveLength(1);
    runtime.dispose();
  });

  it('notifies SDK frame listeners for external render frames', async () => {
    const { engine } = adapter();
    engine.start = (context) => {
      context.firstFrame();
    };
    let callback!: FrameRequestCallback;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((next: FrameRequestCallback) => {
        callback = next;
        return 1;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const runtime = await launch(engine);
    const onFrame = vi.fn();
    runtime.onFrame(onFrame);
    callback(performance.now() + 20);
    expect(onFrame).toHaveBeenCalledOnce();
    runtime.dispose();
  });

  it('rejects multiplayer and scenario claims the scaffold cannot implement', async () => {
    const { engine } = adapter();
    await expect(
      bootExternalGame({ manifest: { ...manifest(), net: { maxSeats: 2 } }, adapter: engine, build: 'test' }),
    ).rejects.toThrow(/multiplayer/i);
    await expect(
      bootExternalGame({ manifest: { ...manifest(), scenarios: ['opening'] }, adapter: engine, build: 'test' }),
    ).rejects.toThrow(/scenario/i);
    expect(engine.start).not.toHaveBeenCalled();
  });

  it('rejects replay claims until external restoration is available', async () => {
    const { engine } = adapter();
    await expect(
      bootExternalGame({ manifest: { ...manifest(), deterministic: true }, adapter: engine, build: 'test' }),
    ).rejects.toThrow(/replay/i);
    expect(engine.start).not.toHaveBeenCalled();
  });

  it('routes Escape from a dynamically created game to the host once per press', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    const key = (type: string) =>
      window.dispatchEvent(new KeyboardEvent(type, { code: 'Escape', bubbles: true, cancelable: true }));
    key('keydown');
    key('keydown');
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(1);
    key('keyup');
    key('keydown');
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(2);
    runtime.dispose();
    key('keyup');
    key('keydown');
    expect(bridge.send.mock.calls.filter(([item]) => item.t === 'host.pause')).toHaveLength(2);
  });

  it('waits for async startup before applying input, settings, viewport, and pause', async () => {
    const { engine, action } = adapter();
    let finish!: () => void;
    engine.start = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    engine.settings = vi.fn();
    engine.viewport = vi.fn();
    let running = true;
    engine.pause = vi.fn(() => {
      running = false;
    });
    engine.resume = vi.fn(() => {
      running = true;
    });
    const runtime = await launch(engine);
    message('settings', { mute: false, volume: 1, textScale: 1, reduceMotion: false });
    message('viewport', {
      w: 640,
      h: 480,
      dpr: 1,
      orientation: 'landscape',
      safe: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { go: true } });
    runtime.clock.advance(20);
    message('lifecycle.pause', {});
    expect(action).not.toHaveBeenCalled();
    expect(engine.settings).not.toHaveBeenCalled();
    expect(engine.viewport).not.toHaveBeenCalled();
    expect(engine.pause).toHaveBeenCalledOnce();
    expect(running).toBe(false);
    finish();
    await vi.waitFor(() => expect(engine.settings).toHaveBeenCalledOnce());
    expect(engine.settings).toHaveBeenCalledOnce();
    expect(engine.viewport).toHaveBeenCalledOnce();
    message('lifecycle.resume', {});
    expect(engine.resume).toHaveBeenCalledOnce();
    runtime.dispose();
  });

  it('accepts a dynamically created canvas and keeps keyboard rebinding and disposal working', async () => {
    const { engine, action } = adapter();
    const canvas = document.createElement('canvas');
    let attached = false;
    engine.start = async (context) => {
      await Promise.resolve();
      context.attachCanvas(canvas);
      attached = true;
    };
    const declared = { ...manifest(), controlBindings: { KeyG: 'go' } };
    const runtime = await launch(engine, false, declared);
    await vi.waitFor(() => expect(attached).toBe(true));
    canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', cancelable: true }));
    runtime.clock.advance(20);
    expect(action).toHaveBeenLastCalledWith(true, 0);
    message('settings', {
      mute: false,
      volume: 1,
      textScale: 1,
      reduceMotion: false,
      keyboardBindings: { KeyH: 'go' },
    });
    runtime.clock.advance(20);
    expect(action).toHaveBeenLastCalledWith(false, 0);
    canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', cancelable: true }));
    runtime.clock.advance(20);
    expect(action).toHaveBeenLastCalledWith(true, 0);
    runtime.dispose();
    const key = new KeyboardEvent('keydown', { code: 'KeyH', cancelable: true });
    canvas.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
  });

  it('leaves native canvas touch and pointer gestures to the game', async () => {
    const { engine } = adapter();
    const canvas = document.createElement('canvas');
    const capture = vi.fn();
    canvas.setPointerCapture = capture;
    const runtime = await launch(engine, false, manifest(), canvas);
    const touch = new Event('touchstart', { cancelable: true });
    Object.defineProperty(touch, 'changedTouches', { value: [{ clientX: 2, clientY: 2 }] });
    canvas.dispatchEvent(touch);
    expect(touch.defaultPrevented).toBe(false);
    canvas.dispatchEvent(new Event('pointerdown'));
    expect(capture).not.toHaveBeenCalled();
    runtime.dispose();
  });

  it('disposes resources on pagehide and ignores events after teardown', async () => {
    const { engine, restoreNative } = adapter();
    const runtime = await launch(engine);
    const cached = new Event('pagehide');
    Object.defineProperty(cached, 'persisted', { value: true });
    window.dispatchEvent(cached);
    expect(engine.dispose).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pagehide'));
    expect(engine.dispose).toHaveBeenCalledOnce();
    expect(restoreNative).toHaveBeenCalledOnce();
    runtime.dispose();
    expect(engine.dispose).toHaveBeenCalledOnce();
  });

  it('cancels pending startup and ignores a late first frame after disposal', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine);
    const context = vi.mocked(engine.start).mock.calls[0]![0];
    runtime.dispose();
    expect(context.signal.aborted).toBe(true);
    context.firstFrame();
    expect(bridge.send.mock.calls.some(([envelope]) => envelope.t === 'load.frame')).toBe(false);
  });

  it('reports an asynchronous startup failure to the host', async () => {
    const { engine } = adapter();
    engine.start = () => Promise.reject(new Error('boot failed'));
    const runtime = await launch(engine);
    await vi.waitFor(() =>
      expect(
        bridge.send.mock.calls.some(
          ([envelope]) => envelope.t === 'error' && envelope.payload.message.includes('boot failed'),
        ),
      ).toBe(true),
    );
    runtime.dispose();
  });

  it('rejects missing or undeclared action bindings before starting the game', async () => {
    const { engine } = adapter();
    delete engine.input.bindings.go;
    await expect(bootExternalGame({ manifest: manifest(), adapter: engine, build: 'test' })).rejects.toThrow(/go/);
    engine.input.bindings.extra = vi.fn();
    engine.input.bindings.go = vi.fn();
    await expect(bootExternalGame({ manifest: manifest(), adapter: engine, build: 'test' })).rejects.toThrow(/extra/);
    expect(engine.start).not.toHaveBeenCalled();
  });

  it('refuses a manifest that advertises saves without a save implementation', async () => {
    const { engine } = adapter();
    await expect(
      bootExternalGame({ manifest: { ...manifest(), saves: true }, adapter: engine, build: 'test' }),
    ).rejects.toThrow(/save/i);
    expect(engine.start).not.toHaveBeenCalled();
  });
});
