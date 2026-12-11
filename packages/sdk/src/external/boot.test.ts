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
  const engine: ExternalGameAdapter = {
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    dispose: vi.fn(),
    input: {
      disableNativeReaders: vi.fn(() => restoreNative),
      bindings: { go: action },
      release: vi.fn(),
      pauseAction: 'start',
    },
  };
  return { engine, action, restoreNative };
}

function manifest() {
  return {
    ...createCounterGame().module.manifest,
    inputs: { actions: { go: 'button' as const, start: 'button' as const } },
    saves: false,
  };
}

async function launch(engine: ExternalGameAdapter, startupHold = false, declared = manifest()) {
  const pending = bootExternalGame({
    manifest: declared,
    adapter: engine,
    build: 'test',
    hostOrigin: 'https://app.test',
  });
  await vi.waitFor(() => expect(bridge.onMessage).toBeTypeOf('function'));
  message('hello', {
    protocol: 1,
    capabilities: ['host.pause'],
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
afterEach(() => vi.restoreAllMocks());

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
    frame({ start: true });
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'host.pause')).toHaveLength(1);
    frame({ start: false });
    frame({ start: true });
    expect(bridge.send.mock.calls.filter(([envelope]) => envelope.t === 'host.pause')).toHaveLength(2);
    runtime.dispose();
  });

  it('waits for the startup hold to end before starting the external engine', async () => {
    const { engine } = adapter();
    const runtime = await launch(engine, true);
    expect(engine.start).not.toHaveBeenCalled();
    message('lifecycle.resume', {});
    expect(engine.start).toHaveBeenCalledOnce();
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
    engine.start = () => expect(nativeReader).toBe(false);
    const runtime = await launch(engine);
    message('input.frame', { playerIndex: 0, tick: 1, source: 'gamepad', actions: { go: true } });
    if (nativeReader) action(true, 0);
    runtime.clock.advance(20);
    expect(action).toHaveBeenCalledExactlyOnceWith(true, 0);
    runtime.dispose();
    expect(nativeReader).toBe(true);
  });

  it('restores even a null save before starting a held game', async () => {
    const { engine } = adapter();
    const restore = vi.fn();
    engine.save = { version: 2, serialize: () => null, restore };
    const runtime = await launch(engine, true, { ...manifest(), saves: true });
    message('save.restore', { saveSchemaVersion: 2, data: null });
    expect(restore).toHaveBeenCalledExactlyOnceWith(null);
    expect(engine.start).not.toHaveBeenCalled();
    message('lifecycle.resume', {});
    expect(engine.start).toHaveBeenCalledOnce();
    runtime.dispose();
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
