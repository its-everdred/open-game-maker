import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handoffOwnedData, type OwnedDataBinding, type OwnedDataHandoffOptions } from './owned-data.js';

class FakePort {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  peer!: FakePort;
  sent: unknown[] = [];
  closed = false;
  start() {}
  close() {
    this.closed = true;
  }
  postMessage(data: unknown) {
    if (this.closed) throw new Error('closed');
    this.sent.push(data);
    queueMicrotask(() => {
      if (!this.peer.closed) this.peer.onmessage?.({ data } as MessageEvent<unknown>);
    });
  }
}
class FakeChannel {
  port1 = new FakePort();
  port2 = new FakePort();
  constructor() {
    this.port1.peer = this.port2;
    this.port2.peer = this.port1;
  }
}

const binding: OwnedDataBinding = { accountId: 'a', sessionEpoch: 'session-a', gameId: 'g', buildId: 'b', packId: 'p' };
let frame: HTMLIFrameElement;
let current: OwnedDataBinding;
let opts: OwnedDataHandoffOptions;
let channels: FakeChannel[];

beforeEach(() => {
  channels = [];
  vi.stubGlobal(
    'MessageChannel',
    class extends FakeChannel {
      constructor() {
        super();
        channels.push(this);
      }
    },
  );
  frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
  frame.src = 'https://games.example.test/d/g/b/grant/index.html';
  document.body.append(frame);
  current = { ...binding };
  opts = {
    iframe: frame,
    binding,
    current: () => current,
    initialDocumentLoaded: () => true,
    authorize: () => true,
    load: async () => [{ path: 'Data/marker.dat', blob: new Blob(['invented data']) }],
    openPort: () => {},
    maxBytes: 1_000,
    timeoutMs: 5_000,
  };
});

afterEach(() => {
  frame.remove();
  vi.unstubAllGlobals();
});

describe('handoffOwnedData', () => {
  it('uses an authorized document-bound port and sends Blob files only after receiver readiness', async () => {
    let peer!: FakePort;
    opts.openPort = (port) => {
      peer = port as unknown as FakePort;
      peer.onmessage = ({ data }) => {
        expect(data).toMatchObject({ type: 'owned-data.files', packId: 'p' });
        const file = (data as { files: { path: string; blob: Blob }[] }).files[0]!;
        expect(file.path).toBe('Data/marker.dat');
        expect(file.blob).toBeInstanceOf(Blob);
        peer.postMessage({ type: 'owned-data.accepted' });
      };
    };
    const completed = handoffOwnedData(opts);
    await vi.waitFor(() => expect(peer).toBeDefined());
    expect(channels[0]!.port1.sent).toEqual([]);
    peer.postMessage({ type: 'owned-data.ready' });
    await expect(completed).resolves.toBeUndefined();
    expect(channels[0]!.port1.sent).toHaveLength(1);
    expect(channels[0]!.port1.closed).toBe(true);
  });

  it('fails closed for a shared-origin sandbox or an unapproved game', async () => {
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    const load = vi.fn(opts.load);
    opts.load = load;
    await expect(handoffOwnedData(opts)).rejects.toThrow('not authorized');
    expect(load).not.toHaveBeenCalled();
    frame.setAttribute('sandbox', 'allow-scripts');
    opts.authorize = () => false;
    await expect(handoffOwnedData(opts)).rejects.toThrow('not authorized');
    expect(load).not.toHaveBeenCalled();
  });

  it('waits for the iframe initial load before starting a handoff', async () => {
    opts.initialDocumentLoaded = () => false;
    const load = vi.fn(opts.load);
    opts.load = load;
    await expect(handoffOwnedData(opts)).rejects.toThrow('not authorized');
    expect(load).not.toHaveBeenCalled();
  });

  it('does not open a port if the account changes during local storage access', async () => {
    let resolveLoad!: (files: { path: string; blob: Blob }[]) => void;
    opts.load = () => new Promise((resolve) => (resolveLoad = resolve));
    const openPort = vi.fn();
    opts.openPort = openPort;
    const completed = handoffOwnedData(opts);
    current = { ...binding, accountId: 'other' };
    resolveLoad([{ path: 'Data/marker.dat', blob: new Blob(['invented']) }]);
    await expect(completed).rejects.toThrow('not authorized');
    expect(openPort).not.toHaveBeenCalled();
  });

  it('revokes a pending handoff if the same account signs in again', async () => {
    opts.timeoutMs = 100;
    let resolveLoad!: (files: { path: string; blob: Blob }[]) => void;
    opts.load = () => new Promise((resolve) => (resolveLoad = resolve));
    const openPort = vi.fn();
    opts.openPort = openPort;
    const completed = handoffOwnedData(opts);
    current = { ...binding, sessionEpoch: 'session-b' };
    resolveLoad([{ path: 'Data/marker.dat', blob: new Blob(['invented']) }]);
    await expect(completed).rejects.toThrow('not authorized');
    expect(openPort).not.toHaveBeenCalled();
  });

  it('stops on navigation even when a port is already connected', async () => {
    let peer!: FakePort;
    opts.openPort = (port) => (peer = port as unknown as FakePort);
    const completed = handoffOwnedData(opts);
    await vi.waitFor(() => expect(peer).toBeDefined());
    frame.dispatchEvent(new Event('load'));
    peer.postMessage({ type: 'owned-data.ready' });
    await expect(completed).rejects.toThrow('navigated');
    expect(channels[0]!.port1.sent).toEqual([]);
    expect(channels[0]!.port1.closed).toBe(true);
  });

  it('rejects unsafe paths, conflicting file trees, oversize files and bridge failure', async () => {
    const openPort = vi.fn();
    opts.openPort = openPort;
    for (const files of [
      [{ path: '../other', blob: new Blob(['x']) }],
      [{ path: '__proto__/other', blob: new Blob(['x']) }],
      [{ path: 'toString/other', blob: new Blob(['x']) }],
      [
        { path: 'Data/é.dat', blob: new Blob(['x']) },
        { path: 'data/é.DAT', blob: new Blob(['x']) },
      ],
      [
        { path: 'a', blob: new Blob(['x']) },
        { path: 'a/b', blob: new Blob(['x']) },
      ],
      [{ path: 'Data/marker.dat', blob: new Blob(['x'.repeat(1001)]) }],
    ]) {
      opts.load = async () => files;
      await expect(handoffOwnedData(opts)).rejects.toThrow();
    }
    expect(openPort).not.toHaveBeenCalled();
    opts.load = async () => [{ path: 'Data/marker.dat', blob: new Blob(['x']) }];
    opts.openPort = () => {
      throw new Error('bridge cannot transfer ports');
    };
    await expect(handoffOwnedData(opts)).rejects.toThrow();
    expect(channels.at(-1)!.port1.sent).toEqual([]);
    expect(channels.at(-1)!.port1.closed).toBe(true);
    expect(channels.at(-1)!.port2.closed).toBe(true);
  });

  it('accepts an empty ancillary file alongside selected data', async () => {
    opts.load = async () => [
      { path: 'Data/marker.dat', blob: new Blob(['synthetic']) },
      { path: 'Data/empty.dat', blob: new Blob([]) },
    ];
    opts.openPort = (port) => {
      const peer = port as unknown as FakePort;
      peer.onmessage = () => peer.postMessage({ type: 'owned-data.accepted' });
      peer.postMessage({ type: 'owned-data.ready' });
    };
    await expect(handoffOwnedData(opts)).resolves.toBeUndefined();
  });

  it('rechecks the account before sending and aborts on disposal', async () => {
    let peer!: FakePort;
    opts.openPort = (port) => (peer = port as unknown as FakePort);
    const completed = handoffOwnedData(opts);
    await vi.waitFor(() => expect(peer).toBeDefined());
    current = { ...binding, accountId: 'other' };
    peer.postMessage({ type: 'owned-data.ready' });
    await expect(completed).rejects.toThrow('not authorized');
    expect(channels[0]!.port1.sent).toEqual([]);

    current = { ...binding };
    const controller = new AbortController();
    opts.signal = controller.signal;
    const cancelled = handoffOwnedData(opts);
    controller.abort();
    await expect(cancelled).rejects.toThrow('cancelled');
  });
});
