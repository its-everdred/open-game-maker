import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ActionFrame, PlayerSettings } from '@ogm/contracts';
import { packImportedSave, type SaveData } from '@ogm/contracts/browser';
import {
  type ShimConformanceSession,
  type ShimObservation,
  type ShimSaveSample,
} from '../../gm-verify/src/shims/conformance.js';
import { JSDOM } from 'jsdom';
import { vi } from 'vitest';

import { createExternalStorage } from '../src/external/storage.js';
import { createShimHostV1 } from '../src/shim-core/index.js';
import { launchJsLoop } from '../src/shim-jsloop/runtime.js';
import { jsloopStage } from '../src/shim-jsloop/stage.js';
import { transformJsLoopModules } from '../src/shim-jsloop/transform.js';
import { signalDrift, signalStorage, sourceDir } from '../src/shim-jsloop/fixture/config.js';

type Stats = {
  frames: number;
  keyDown: number;
  keyUp: number;
  nativePauses: number;
  physicalPads: number;
  restored?: Record<string, string | null>;
};
const seed = Object.fromEntries([...signalStorage.keys].sort().map((key) => [key, `prior:${key}`]));
const bytes = await packImportedSave({
  saveSchemaVersion: signalStorage.saveSchemaVersion,
  compatibility: signalStorage.compatibility,
  files: [{ path: 'local-storage.json', bytes: new TextEncoder().encode(JSON.stringify(Object.entries(seed))) }],
});
const sample: ShimSaveSample = { format: signalStorage.saveSchemaVersion, bytes: Array.from(bytes), slot: 'auto' };
type InputStep = Parameters<Parameters<typeof createShimHostV1>[0]['onStep']>[0];
const viewport = {
  w: 390,
  h: 844,
  dpr: 1,
  orientation: 'portrait' as const,
  safe: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** The scheduler runs its real callbacks; the driver supplies deterministic time and browser nodes. */
async function open(): Promise<ShimConformanceSession> {
  const { config, pins } = await signalDrift('unused', sourceDir, true);
  const original = await readFile(join(sourceDir, config.game), 'utf8');
  const program = transformJsLoopModules(new Map([[config.game, original]]), config.transforms).get(config.game)!;
  const browser = new JSDOM(await readFile(join(sourceDir, 'index.html'), 'utf8'), {
    url: 'https://frame.fixture/?storage',
    pretendToBeVisual: true,
  });
  const page = browser.window;
  let wallTime = 0;
  let frameId = 0;
  let audioTicks = 0;
  let paused = true;
  let hostPauses = 0;
  let startupHold = true;
  const audio: { context?: FixtureAudio } = {};
  const order: Array<'restore' | 'engine-read' | 'render' | 'complete'> = [];
  const storage = createExternalStorage({
    saveSchemaVersion: signalStorage.saveSchemaVersion,
    compatibility: signalStorage.compatibility,
    localStorage: signalStorage.keys,
  });
  let restored: SaveData<Uint8Array> | undefined;
  let releaseRestore!: (value: SaveData<Uint8Array> | undefined) => void;
  const pending = new Promise<SaveData<Uint8Array> | undefined>((resolve) => {
    releaseRestore = resolve;
  });
  const callbacks = new Map<number, FrameRequestCallback>();
  const input = new Set<InputStep>();
  const settings = new Set<(state: PlayerSettings) => void>();
  const viewportListeners = new Set<(value: typeof viewport) => void>();
  let currentSettings = { volume: 0.35, mute: false, textScale: 1, reduceMotion: false };

  /** Audio tick opportunities observe whether the game-owned graph is running. */
  class FixtureAudio {
    state = 'suspended';
    started = false;
    readonly destination = {};
    readonly gains: Array<{ gain: { value: number }; connect(): void; disconnect(): void }> = [];
    constructor() {
      audio.context = this;
    }
    createGain() {
      const node = { gain: { value: 0 }, connect() {}, disconnect() {} };
      this.gains.push(node);
      return node;
    }
    createOscillator() {
      return {
        frequency: { value: 0 },
        connect() {},
        start: () => {
          this.started = true;
        },
      };
    }
    async resume() {
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
    async close() {
      this.state = 'closed';
    }
  }

  const draw = {
    fillRect() {
      if (!order.includes('render')) order.push('render');
    },
    clearRect() {},
    beginPath() {},
    arc() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    stroke() {},
    fillText() {},
  };
  vi.spyOn(page.HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => draw as unknown as CanvasRenderingContext2D,
  );
  const navigator = { getGamepads: () => [{ connected: true }], userActivation: { isActive: false } };
  Object.defineProperty(page.navigator, 'userActivation', { value: navigator.userActivation });
  const frameGlobals = {
    window: page,
    document: page.document,
    navigator,
    HTMLCanvasElement: page.HTMLCanvasElement,
    Event: page.Event,
    EventTarget: page.EventTarget,
    KeyboardEvent: page.KeyboardEvent,
    AbortController: page.AbortController,
    AudioContext: FixtureAudio,
    performance: { now: () => wallTime },
  };
  function installGlobals() {
    for (const [name, value] of Object.entries(frameGlobals)) vi.stubGlobal(name, value);
  }
  installGlobals();
  page.requestAnimationFrame = (callback) => {
    callbacks.set(++frameId, callback);
    return frameId;
  };
  page.cancelAnimationFrame = (id) => {
    callbacks.delete(id);
  };

  let progress = 0;
  let completions = 0;
  const shim = createShimHostV1(
    {
      hooks: { ready: true },
      host: {
        capabilities: new Set(['host.pause']),
        viewport: {
          current: () => viewport,
          onChange(callback) {
            viewportListeners.add(callback);
            return () => {
              viewportListeners.delete(callback);
            };
          },
        },
        settings: {
          onChange(callback) {
            settings.add(callback);
            callback(currentSettings);
            return () => {
              settings.delete(callback);
            };
          },
        },
      },
      onStep(callback) {
        input.add(callback);
        return () => {
          input.delete(callback);
        };
      },
      send(type) {
        if (type === 'load.progress') progress++;
        if (type === 'load.done') {
          completions++;
          order.push('complete');
        }
      },
    },
    {
      startupRestore: { pending, timeoutMs: 5000 },
      loadReport: () => ({
        ms: wallTime,
        fetchedBytes: 0,
        cachedBytes: 0,
        fetchedFiles: 0,
        cachedFiles: 0,
        persisted: null,
      }),
    },
  );
  const game = launchJsLoop(config.runtime, shim, {
    startPaused: true,
    async prepareStorage() {
      if (!storage.localStorage) throw new Error('Missing scoped game setting storage');
      return { storage: storage.localStorage, dispose: storage.dispose };
    },
    async loadEntry() {
      // Execute the original game's real, checked script in its fixture window.
      const execute = new Function('globalThis', 'navigator', program) as (scope: unknown, device: unknown) => void;
      execute(page, navigator);
      const observed = stats().restored;
      if (observed && Object.entries(seed).every(([key, value]) => observed[key] === value)) order.push('engine-read');
    },
  });

  const stats = () =>
    (Reflect.get(page, '__signalDrift') as Stats | undefined) ?? {
      frames: 0,
      keyDown: 0,
      keyUp: 0,
      nativePauses: 0,
      physicalPads: 0,
      restored: undefined,
    };
  const send = (actions: ActionFrame['actions']) => {
    const frame: ActionFrame = { source: 'gamepad', playerIndex: 0, tick: frameId, actions };
    for (const callback of input) callback(1 / 60, [frame]);
  };
  const release = () => {
    game.dispose();
    shim.dispose();
    storage.dispose();
  };
  return {
    observe(): ShimObservation {
      const gameStats = stats();
      return {
        bridgeReady: Boolean(game.loaded) && progress > 0,
        startupHold,
        progress,
        completions,
        hostPauses,
        renderedFrames: gameStats.frames,
        order: [...order],
        inputDowns: gameStats.keyDown,
        inputUps: gameStats.keyUp,
        nativeInputs: gameStats.physicalPads,
        held: gameStats.keyDown > gameStats.keyUp,
        nativePauses: gameStats.nativePauses,
        gameTicks: gameStats.frames,
        audioTicks,
        gain: audio.context?.gains[0]?.gain.value ?? 0,
        registrations: input.size + settings.size + viewportListeners.size + callbacks.size,
      };
    },
    async releaseStartup() {
      releaseRestore(restored);
      await game.loaded;
      startupHold = false;
      paused = false;
      game.setPaused(false);
      navigator.userActivation.isActive = true;
      send({ launch: true });
      navigator.userActivation.isActive = false;
      send({});
    },
    advance(opportunities) {
      for (let i = 0; i < opportunities; i++) {
        wallTime += 1000 / 60;
        const waiting = [...callbacks.values()];
        callbacks.clear();
        for (const callback of waiting) callback(wallTime);
        if (audio.context?.state === 'running' && audio.context.started) audioTicks++;
      }
    },
    press(held) {
      send({ left: held });
    },
    pause(source) {
      if (source === 'escape') page.dispatchEvent(new page.KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
      if (paused) return;
      paused = true;
      hostPauses++;
      game.setPaused(true);
    },
    resume() {
      paused = false;
      game.setPaused(false);
    },
    blur() {
      page.dispatchEvent(new page.Event('blur'));
    },
    setVolume(volume, mute) {
      currentSettings = { ...currentSettings, volume, mute };
      for (const callback of settings) callback(currentSettings);
    },
    dispose: release,
    close() {
      release();
      browser.window.close();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    },
    save: {
      async restore(next) {
        if (!startupHold || next.slot !== sample.slot) return false;
        const payload = { saveSchemaVersion: next.format, data: Uint8Array.from(next.bytes) };
        try {
          await storage.restore(payload);
          restored = payload;
          order.push('restore');
          return true;
        } catch {
          return false;
        }
      },
      async capture() {
        const captured = await storage.capture();
        return { format: captured.saveSchemaVersion, bytes: Array.from(captured.data), slot: sample.slot };
      },
      async reopen(next) {
        const fresh = await open();
        try {
          if (!(await fresh.save!.restore(next)))
            throw new Error('Fresh Signal Drift scope rejected the approved save');
          await fresh.releaseStartup();
          await fresh.advance(1);
          if (!(await fresh.observe()).order.includes('engine-read'))
            throw new Error('Fresh engine did not see its selected save');
          return await fresh.save!.capture();
        } finally {
          await fresh.close();
          installGlobals();
        }
      },
    },
    stage: {
      async rejectInvalidInput() {
        const directory = await mkdtemp(join(tmpdir(), 'signal-drift-conformance-'));
        try {
          const inputs = pins.inputs.map((file) =>
            file.path === config.game ? { ...file, sha256: '0'.repeat(64) } : file,
          );
          let rejected = false;
          try {
            await jsloopStage.stage({ ...config, outputDir: join(directory, 'game') }, { ...pins, inputs });
          } catch (error) {
            rejected = error instanceof Error && error.message.includes('digest mismatch');
          }
          return { rejected, outputs: (await readdir(directory)).length };
        } finally {
          await rm(directory, { recursive: true, force: true });
        }
      },
    },
  };
}

export const signalDriftConformance = { name: 'Signal Drift own-loop shim', open, saved: sample, stages: true };
