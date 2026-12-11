import { afterEach, expect, it, vi } from 'vitest';
import type { DesignDoc } from '@ogm/contracts/browser';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api/client', () => ({ api }));
import { mountGameFrame } from './frame';

afterEach(() => {
  api.mockReset();
  vi.restoreAllMocks();
});

it('forwards scene requests for the mounted game and returns unavailable reads', async () => {
  const listeners = new Map<string, (payload: never) => void>();
  const frame = {
    bridge: { dropped: 0 },
    on: vi.fn((type: string, callback: (payload: never) => void) => {
      listeners.set(type, callback);
      return () => listeners.delete(type);
    }),
    setMode: vi.fn(),
    setSettings: vi.fn(),
    send: vi.fn(),
    dispose: vi.fn(),
  };
  const controller = mountGameFrame({
    container: document.createElement('div'),
    gamesOrigin: 'http://127.0.0.1:10001',
    gameId: 'game',
    buildId: 'build',
    mode: 'play',
    design: { rev: 0, doc: {} as DesignDoc },
    create: () => frame,
  });
  api.mockResolvedValueOnce({ scenes: [{ scene: 'room', rev: 3 }] });
  listeners.get('scenes.request')!({ requestId: 'one', kind: 'list' } as never);
  await vi.waitFor(() =>
    expect(frame.send).toHaveBeenCalledWith('scenes.result', {
      requestId: 'one',
      ok: true,
      kind: 'list',
      scenes: [{ scene: 'room', rev: 3 }],
    }),
  );
  expect(api).toHaveBeenCalledWith('/games/game/scenes');
  api.mockRejectedValueOnce(new Error('missing'));
  listeners.get('scenes.request')!({ requestId: 'two', kind: 'read', ref: { scene: 'room', rev: 3 } } as never);
  await vi.waitFor(() => expect(frame.send).toHaveBeenCalledWith('scenes.result', { requestId: 'two', ok: false }));
  expect(api).toHaveBeenCalledWith('/games/game/scenes/room?rev=3');
  controller.dispose();
});
