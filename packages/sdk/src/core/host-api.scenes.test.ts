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
});
