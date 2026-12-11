import { describe, expect, it, vi } from 'vitest';
import { SdkHostApi } from './host-api.js';

describe('host scene pool', () => {
  it('correlates requests and rejects an unavailable pool', async () => {
    const send = vi.fn();
    const host = new SdkHostApi(send, vi.fn());
    await expect(host.scenes.list()).rejects.toThrow('unavailable');
    host.setCapabilities(['scenes']);
    const first = host.scenes.list();
    const second = host.scenes.list();
    expect(send).toHaveBeenCalledWith('scenes.request', { requestId: 'scene-1', kind: 'list' });
    host.receiveScenes({ requestId: 'scene-2', ok: false });
    await expect(second).rejects.toThrow('unavailable');
    host.receiveScenes({ requestId: 'scene-1', ok: true, kind: 'list', scenes: [] });
    await expect(first).resolves.toEqual([]);
    const read = host.scenes.read({ scene: 'room', rev: 2 });
    expect(send).toHaveBeenCalledWith('scenes.request', {
      requestId: 'scene-3',
      kind: 'read',
      ref: { scene: 'room', rev: 2 },
    });
    host.receiveScenes({ requestId: 'scene-3', ok: false });
    await expect(read).rejects.toThrow('unavailable');
    const next = host.scenes.read({ scene: 'room', rev: 2 });
    const head = {
      rev: 2,
      doc: {
        schemaVersion: 1 as const,
        game: 'game',
        scene: 'room',
        packAdapter: 'models-3d',
        layers: {},
        objects: {},
        hd2d: {},
      },
    };
    host.receiveScenes({ requestId: 'scene-4', ok: true, kind: 'read', head });
    await expect(next).resolves.toEqual(head);
    const pending = host.scenes.list();
    host.dispose();
    await expect(pending).rejects.toThrow('closed');
    await expect(host.scenes.list()).rejects.toThrow('unavailable');
  });

  it('queues a pool of concurrent reads below the host concurrency and rate limits', async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn();
      const host = new SdkHostApi(send, vi.fn());
      host.setCapabilities(['scenes']);
      const reads = Array.from({ length: 14 }, (_, index) => host.scenes.read({ scene: `room-${index}`, rev: 1 }));
      expect(send).toHaveBeenCalledTimes(4);
      const finish = (index: number) => {
        const [, request] = send.mock.calls[index]!;
        host.receiveScenes({
          requestId: request.requestId,
          ok: true,
          kind: 'read',
          head: {
            rev: 1,
            doc: {
              schemaVersion: 1,
              game: 'game',
              scene: request.ref.scene,
              packAdapter: 'models-3d',
              layers: {},
              objects: {},
              hd2d: {},
            },
          },
        });
      };
      for (let index = 0; index < 10; index++) finish(index);
      expect(send).toHaveBeenCalledTimes(10);
      await vi.advanceTimersByTimeAsync(1_001);
      expect(send).toHaveBeenCalledTimes(14);
      for (let index = 10; index < 14; index++) finish(index);
      expect((await Promise.all(reads)).map((head) => head.doc.scene)).toEqual(
        Array.from({ length: 14 }, (_, index) => `room-${index}`),
      );
      host.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects queued reads when the scene service closes', async () => {
    const send = vi.fn();
    const host = new SdkHostApi(send, vi.fn());
    host.setCapabilities(['scenes']);
    const reads = Array.from({ length: 5 }, (_, index) => host.scenes.read({ scene: `room-${index}`, rev: 1 }));
    const settled = Promise.allSettled(reads);
    expect(send).toHaveBeenCalledTimes(4);
    host.dispose();
    expect((await settled).map((result) => result.status)).toEqual(Array(5).fill('rejected'));
  });
});
