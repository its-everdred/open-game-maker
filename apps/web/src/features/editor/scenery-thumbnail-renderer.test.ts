import { afterEach, expect, it, vi } from 'vitest';

const loadModel = vi.hoisted(() => vi.fn());
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    constructor(private manager: import('three').LoadingManager) {}
    setMeshoptDecoder() {
      return this;
    }
    loadAsync(url: string) {
      return loadModel(url, this.manager);
    }
  },
}));

import { renderSceneModel } from './scenery-thumbnail-renderer';

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('releases the shared preview queue when a model load stalls', async () => {
  vi.useFakeTimers();
  let signal: AbortSignal | undefined;
  let finish!: (result: unknown) => void;
  loadModel.mockImplementation((_url: string, manager: import('three').LoadingManager) => {
    signal = manager.abortController.signal;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const firstFailure = vi.fn();
  const nextFailure = vi.fn();
  void renderSceneModel('/stalled.glb', 0, () => true).catch(firstFailure);
  void renderSceneModel('/closed.glb', 0, () => false).catch(nextFailure);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(firstFailure).toHaveBeenCalledOnce();
  expect(nextFailure).toHaveBeenCalledOnce();
  expect(loadModel).toHaveBeenCalledTimes(1);
  expect(signal?.aborted).toBe(true);
  const disposeGeometry = vi.fn();
  const disposeMaterial = vi.fn();
  finish({
    scene: {
      traverse: (visit: (object: unknown) => void) =>
        visit({
          isMesh: true,
          geometry: { dispose: disposeGeometry },
          material: { dispose: disposeMaterial },
        }),
    },
  });
  await Promise.resolve();
  expect(disposeGeometry).toHaveBeenCalledOnce();
  expect(disposeMaterial).toHaveBeenCalledOnce();
});
