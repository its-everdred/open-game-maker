import { describe, expect, it, vi } from 'vitest';

import { createFreecivWorkerBridge, type FreecivWorkerOptions } from './index.js';

function fixture(overrides: Partial<FreecivWorkerOptions> = {}) {
  const workers: FakeWorker[] = [];
  const onSave = vi.fn();
  const onError = vi.fn();
  const onExit = vi.fn();
  const files = { '/data/ruleset': new Uint8Array([1, 2]), '/wg/restore.sav': new Uint8Array([3]) };
  const bridge = createFreecivWorkerBridge({
    createWorker: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker as unknown as Worker;
    },
    files: () => files,
    maxFilesBytes: 32,
    maxSaveBytes: 4,
    onSave,
    onError,
    onExit,
    ...overrides,
  });
  return { bridge, workers, files, onSave, onError, onExit };
}

class FakeWorker {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent<unknown>) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  send(data: unknown) {
    this.onmessage?.({ data } as MessageEvent<unknown>);
  }
}

describe('Freeciv local-worker bridge', () => {
  it('starts with copied files, then connects only to the worker listening port', () => {
    const port1 = { close: vi.fn() } as unknown as MessagePort;
    const port2 = { close: vi.fn() } as unknown as MessagePort;
    const { bridge, workers, files } = fixture({ createChannel: () => ({ port1, port2 }) });
    const args = ['--file', '/wg/restore.sav'];
    expect(bridge.hooks.wgServerExited()).toBe(true);
    expect(bridge.hooks.wgStartServer(args)).toBe(true);
    const worker = workers[0]!;
    const [message, transfers] = worker.postMessage.mock.calls[0]!;
    expect(message).toEqual({ type: 'start', args, files });
    expect(transfers).toEqual([message.files['/data/ruleset'].buffer, message.files['/wg/restore.sav'].buffer]);
    args[0] = 'changed';
    files['/data/ruleset'][0] = 9;
    expect(message.args[0]).toBe('--file');
    expect([...message.files['/data/ruleset']]).toEqual([1, 2]);
    expect(bridge.hooks.wgServerExited()).toBe(false);
    expect(bridge.hooks.wgStartServer([])).toBe(false);
    expect(bridge.hooks.wgPipe.connect(5556)).toBeNull();
    worker.send({ type: 'listening', port: 5556 });
    expect(bridge.hooks.wgPipe.connect(5557)).toBeNull();
    expect(bridge.hooks.wgPipe.connect(5556)).toBe(port1);
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'connect', port: port2 }, [port2]);
    bridge.hooks.wgStopServer();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(port1.close).toHaveBeenCalledOnce();
    expect(bridge.hooks.wgServerExited()).toBe(true);
    expect(bridge.hooks.wgPipe.connect(5556)).toBeNull();
  });

  it('delivers only nonempty, bounded save bytes and copies them for the caller', () => {
    const { bridge, workers, onSave, onError } = fixture();
    bridge.hooks.wgStartServer([]);
    const worker = workers[0]!;
    worker.send({ type: 'snapshotted' });
    worker.send({ type: 'saved', bytes: new Uint8Array() });
    worker.send({ type: 'saved', bytes: new Uint8Array(5) });
    worker.send({ type: 'saved', bytes: 'not bytes' });
    expect(onError).toHaveBeenCalledTimes(3);
    expect(onSave).not.toHaveBeenCalled();
    const bytes = new Uint8Array([4, 5]);
    worker.send({ type: 'saved', path: '/wg/snapshot.sav.gz', bytes });
    bytes.fill(0);
    expect([...onSave.mock.calls[0]![0]]).toEqual([4, 5]);
    bridge.dispose();
  });

  it('does not treat a snapshot acknowledgement as a completed save', () => {
    const { bridge, workers, onSave } = fixture();
    expect(bridge.requestSnapshot()).toBe(false);
    bridge.hooks.wgStartServer([]);
    expect(bridge.requestSnapshot()).toBe(true);
    expect(workers[0]!.postMessage).toHaveBeenLastCalledWith({ type: 'snapshot' });
    workers[0]!.send({ type: 'snapshotted' });
    expect(onSave).not.toHaveBeenCalled();
    workers[0]!.send({ type: 'saved', bytes: new Uint8Array([7]) });
    expect(onSave).toHaveBeenCalledOnce();
    bridge.dispose();
  });

  it('ignores events from an old worker after stop and restart', () => {
    const { bridge, workers, onSave, onExit } = fixture();
    bridge.hooks.wgStartServer([]);
    const oldHandler = workers[0]!.onmessage!;
    bridge.hooks.wgStopServer();
    bridge.hooks.wgStartServer([]);
    oldHandler({ data: { type: 'saved', bytes: new Uint8Array([1]) } } as MessageEvent<unknown>);
    oldHandler({ data: { type: 'exit', code: 1 } } as MessageEvent<unknown>);
    expect(onSave).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
    expect(bridge.hooks.wgServerExited()).toBe(false);
    workers[1]!.send({ type: 'exit', code: 0 });
    expect(workers[1]!.terminate).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledWith(0);
    expect(bridge.hooks.wgServerExited()).toBe(true);
    bridge.dispose();
    expect(bridge.hooks.wgStartServer([])).toBe(false);
  });

  it('rejects oversized startup data before creating a worker', () => {
    const createWorker = vi.fn();
    const { bridge, onError } = fixture({ createWorker, maxFilesBytes: 2 });
    expect(bridge.hooks.wgStartServer([])).toBe(false);
    expect(createWorker).not.toHaveBeenCalled();
    expect(onError.mock.calls[0]![0].message).toContain('exceed');
    expect(bridge.hooks.wgServerExited()).toBe(true);
  });

  it('terminates a failed worker and allows a clean restart', () => {
    const { bridge, workers, onError } = fixture();
    bridge.hooks.wgStartServer([]);
    const preventDefault = vi.fn();
    workers[0]!.onerror?.({ preventDefault } as unknown as ErrorEvent);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]![0].message).toContain('worker failed');
    expect(workers[0]!.terminate).toHaveBeenCalledOnce();
    expect(bridge.hooks.wgServerExited()).toBe(true);
    expect(bridge.hooks.wgStartServer([])).toBe(true);
    bridge.dispose();
    expect(workers[1]!.terminate).toHaveBeenCalledOnce();
  });

  it('cleans up if a snapshot or port transfer fails', () => {
    const { bridge, workers, onError } = fixture();
    bridge.hooks.wgStartServer([]);
    workers[0]!.postMessage.mockImplementationOnce(() => {
      throw new Error('failed');
    });
    expect(bridge.requestSnapshot()).toBe(false);
    expect(workers[0]!.terminate).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]![0].message).toContain('snapshot');
    bridge.hooks.wgStartServer([]);
    workers[1]!.send({ type: 'listening', port: 5556 });
    workers[1]!.postMessage.mockImplementationOnce(() => {
      throw new Error('failed');
    });
    expect(bridge.hooks.wgPipe.connect(5556)).toBeNull();
    expect(workers[1]!.terminate).toHaveBeenCalledOnce();
    expect(onError.mock.calls[1]![0].message).toContain('connection');
    bridge.dispose();
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid byte limit %s', (limit) => {
    expect(() => fixture({ maxFilesBytes: limit })).toThrow('byte limit');
    expect(() => fixture({ maxSaveBytes: limit })).toThrow('byte limit');
  });
});
