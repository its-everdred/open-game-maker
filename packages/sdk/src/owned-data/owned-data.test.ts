// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { receiveOwnedDataPort } from './receive.js';
import { mountOwnedData, type OwnedDataWorkerFs } from './workerfs.js';

class FakePort {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  sent: unknown[] = [];
  closed = false;
  start() {}
  close() {
    this.closed = true;
  }
  postMessage(data: unknown) {
    this.sent.push(data);
  }
  receive(data: unknown) {
    this.onmessage?.({ data } as MessageEvent<unknown>);
  }
}

const file = () => ({ path: 'Data/marker.dat', blob: new Blob(['invented']) });

afterEach(() => vi.unstubAllGlobals());

describe('owned data receiver', () => {
  it('accepts only the expected pack and acknowledges valid Blob files', async () => {
    const port = new FakePort();
    const received = receiveOwnedDataPort(port as unknown as MessagePort, { packId: 'p', maxBytes: 100 });
    expect(port.sent).toEqual([{ type: 'owned-data.ready' }]);
    port.receive({ type: 'owned-data.files', packId: 'p', files: [file()] });
    const pack = await received;
    expect(pack.files[0]?.path).toBe('Data/marker.dat');
    expect(pack.files[0]?.blob).toBeInstanceOf(Blob);
    expect(port.sent[1]).toEqual({ type: 'owned-data.accepted' });
    expect(port.closed).toBe(true);
  });

  it('rejects wrong packs, unsafe paths and data over the configured size limit', async () => {
    for (const message of [
      { type: 'owned-data.files', packId: 'other', files: [file()] },
      { type: 'owned-data.files', packId: 'p', files: [{ path: '../escape', blob: new Blob(['x']) }] },
      { type: 'owned-data.files', packId: 'p', files: [{ path: 'ToString/child', blob: new Blob(['x']) }] },
      {
        type: 'owned-data.files',
        packId: 'p',
        files: [
          { path: 'Data/é.dat', blob: new Blob(['x']) },
          { path: 'data/é.DAT', blob: new Blob(['x']) },
        ],
      },
      {
        type: 'owned-data.files',
        packId: 'p',
        files: [{ path: 'Data/marker.dat', blob: new Blob(['x'.repeat(101)]) }],
      },
    ]) {
      const port = new FakePort();
      const received = receiveOwnedDataPort(port as unknown as MessagePort, { packId: 'p', maxBytes: 100 });
      port.receive(message);
      await expect(received).rejects.toThrow('Invalid owned data');
      expect(port.sent).toEqual([{ type: 'owned-data.ready' }]);
      expect(port.closed).toBe(true);
    }
  });

  it('cancels and releases the port when the session is disposed', async () => {
    const port = new FakePort();
    const controller = new AbortController();
    const received = receiveOwnedDataPort(port as unknown as MessagePort, {
      packId: 'p',
      maxBytes: 100,
      signal: controller.signal,
    });
    controller.abort();
    await expect(received).rejects.toThrow('cancelled');
    expect(port.closed).toBe(true);
  });
});

describe('mountOwnedData', () => {
  it('selects the read-only WORKERFS backend and keeps the save tree separate', () => {
    vi.stubGlobal('FileReaderSync', class {});
    const workerFs = {};
    const fs = {
      filesystems: { WORKERFS: workerFs },
      mkdir: vi.fn(),
      mount: vi.fn(),
      unmount: vi.fn(),
      rmdir: vi.fn(),
    } satisfies OwnedDataWorkerFs;
    const entry = file();
    const unmount = mountOwnedData(fs, { mount: '/RCT', files: [entry], maxBytes: 100, savePaths: ['/persistent'] });
    expect(fs.mkdir).toHaveBeenCalledWith('/RCT');
    expect(fs.mount).toHaveBeenCalledWith(workerFs, { blobs: [{ name: entry.path, data: entry.blob }] }, '/RCT');
    unmount();
    unmount();
    expect(fs.unmount).toHaveBeenCalledOnce();
    expect(fs.rmdir).toHaveBeenCalledOnce();
  });

  it('refuses overlapping save paths, malformed mounts, and unsupported environments', () => {
    const fs = {
      filesystems: { WORKERFS: {} },
      mkdir: vi.fn(),
      mount: vi.fn(),
      unmount: vi.fn(),
      rmdir: vi.fn(),
    } satisfies OwnedDataWorkerFs;
    const options = { mount: '/RCT', files: [file()], maxBytes: 100, savePaths: ['/persistent'] };
    expect(() => mountOwnedData(fs, options)).toThrow();
    vi.stubGlobal('FileReaderSync', class {});
    for (const [mount, savePaths] of [
      ['/RCT', ['/RCT/save']],
      ['/RCT/data', ['/RCT']],
      ['/RCT', ['/rct/save']],
      ['/../RCT', ['/persistent']],
      ['/persistent/data', ['/saves']],
      ['/RCT', ['/']],
    ] as const) {
      expect(() => mountOwnedData(fs, { ...options, mount, savePaths })).toThrow();
    }
    expect(fs.mkdir).not.toHaveBeenCalled();
  });

  it('removes the new mount directory if WORKERFS mounting fails', () => {
    vi.stubGlobal('FileReaderSync', class {});
    const fs = {
      filesystems: { WORKERFS: {} },
      mkdir: vi.fn(),
      mount: vi.fn(() => {
        throw new Error('mount failed');
      }),
      unmount: vi.fn(),
      rmdir: vi.fn(),
    } satisfies OwnedDataWorkerFs;
    expect(() => mountOwnedData(fs, { mount: '/RCT', files: [file()], maxBytes: 100, savePaths: [] })).toThrow(
      'mount failed',
    );
    expect(fs.rmdir).toHaveBeenCalledWith('/RCT');
  });
});
