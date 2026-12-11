import type { GameInstance, GameManifest, HostApi, PlayerSettings, SaveData, Viewport } from '@ogm/contracts';
import { z } from 'zod';

import { boot } from '../core/boot.js';
import type { BuildKind, Runtime } from '../core/runtime.js';
import { loadReport } from '../shim-mgba/load-report.js';
import { installStandaloneHost } from '../shim-mgba/standalone.js';
import { createExternalInput, type ExternalInput } from './input.js';

export interface ExternalGameContext {
  host: HostApi;
  /** Report the first visible game frame, not merely an initialized canvas or downloaded assets. */
  firstFrame(): void;
  /** Check this after asynchronous startup before advancing the simulation. */
  isPaused(): boolean;
  signal: AbortSignal;
}

/** Game-specific hooks. The game must pause simulation, workers and audio, and hide its duplicate pause menu. */
export interface ExternalGameAdapter<S = unknown> {
  start(context: ExternalGameContext): void | Promise<void>;
  pause(): void;
  resume(): void;
  dispose(): void;
  input: ExternalInput;
  settings?(settings: PlayerSettings): void;
  viewport?(viewport: Viewport): void;
  save?: { version: number; serialize(): S; restore(data: S): void };
}

export interface ExternalGameOptions<S = unknown> {
  manifest: GameManifest;
  adapter: ExternalGameAdapter<S>;
  build: BuildKind;
  hostOrigin?: string;
  /** Existing canvas for the SDK keyboard mapping; omit when the game receives only host action frames. */
  canvas?: HTMLCanvasElement;
}

const emptyDesign = z
  .object({
    schemaVersion: z.literal(1).default(1),
    globals: z.looseObject({}).prefault({}),
    entities: z.record(z.string(), z.never()).default({}),
  })
  .prefault({});
type EmptyDesign = z.infer<typeof emptyDesign>;

/** Boot an existing game through the SDK while keeping its source and build in its own repository. */
export async function bootExternalGame<S>(options: ExternalGameOptions<S>): Promise<Runtime<EmptyDesign, S | null>> {
  const { adapter } = options;
  if (options.manifest.saves !== Boolean(adapter.save))
    throw new Error('External save declaration requires save hooks');
  if (adapter.save && (!Number.isInteger(adapter.save.version) || adapter.save.version < 0))
    throw new Error('External save version must be a non-negative integer');
  const manifest: GameManifest = {
    ...options.manifest,
    capabilities: [...new Set([...options.manifest.capabilities, 'external-game'])],
    palette: { categories: [], items: [] },
    tools: [],
    gizmos: {},
    controls: [],
    editorPanels: [],
  };
  // Validate the mapping before starting or creating the bridge.
  createExternalInput(manifest, adapter.input, undefined, () => 0);
  if (!options.hostOrigin && window.parent === window) installStandaloneHost(options.build);
  const abort = new AbortController();
  const startedAt = performance.now();
  let paused = false;
  let started = false;
  let active = false;
  let disposed = false;
  let begin = () => {};
  let release = () => adapter.input.release();
  let cleanup = () => {};
  const module = {
    manifest,
    designSchema: emptyDesign,
    controls: [],
    async mount(host: HostApi): Promise<GameInstance<EmptyDesign, S | null>> {
      const restoreReaders = adapter.input.disableNativeReaders();
      const stopSettings = adapter.settings
        ? host.settings.onChange((settings) => adapter.settings?.(settings))
        : () => {};
      const stopViewport = adapter.viewport
        ? host.viewport.onChange((viewport) => adapter.viewport?.(viewport))
        : () => {};
      cleanup = () => {
        stopSettings();
        stopViewport();
        restoreReaders();
      };
      return {
        pause() {
          paused = true;
          release();
          if (started) adapter.pause();
        },
        resume() {
          paused = false;
          if (!active) return;
          if (started) adapter.resume();
          else begin();
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          abort.abort();
          release();
          try {
            adapter.dispose();
          } finally {
            cleanup();
          }
        },
        applyDesign: () => 'live',
        serialize: () => ({
          saveSchemaVersion: adapter.save?.version ?? 1,
          data: adapter.save ? adapter.save.serialize() : null,
        }),
        restore: (save: SaveData<S | null>) => {
          if (adapter.save) adapter.save.restore(save.data as S);
        },
        net: {
          spawn() {},
          despawn() {},
          snapshot: () => ({ tick: 0, state: null }),
          applySnapshot() {},
          hud: () => ({}),
        },
      };
    },
  };
  const runtime = await boot(module, {
    hostOrigin: options.hostOrigin ?? (window.parent === window ? location.origin : undefined),
    build: options.build,
    headless: true,
  });
  runtime.hooks.ready = false;
  runtime.send('load.progress', { phase: 'boot', loaded: 0, total: 1, cachedBytes: 0 });
  const input = createExternalInput(
    manifest,
    adapter.input,
    runtime.host.capabilities.has('host.pause') ? () => runtime.host.requestPause?.() : undefined,
    () => runtime.localPlayerIndex,
  );
  release = input.release;
  runtime.attachInput({
    canvas: options.canvas,
    mapping: { keyboard: manifest.controlBindings ?? {}, touch: 'tap', gamepad: {}, pointerLock: false },
  });
  runtime.onStep((_dt, frames) => {
    for (const frame of frames) input.accept(frame);
  });
  let last: number | undefined;
  let frame = 0;
  const tick = (now: number) => {
    if (disposed) return;
    runtime.clock.advance(last === undefined ? 0 : Math.min(50, Math.max(0, now - last)));
    last = now;
    frame = requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  const previousCleanup = cleanup;
  cleanup = () => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    previousCleanup();
  };
  let firstFrame = false;
  const reportFailure = (error: unknown) => {
    if (!disposed) {
      const send = runtime.send as (type: string, payload: unknown) => void;
      send('error', { code: 'runtime_failed', message: String(error).slice(0, 500) });
    }
  };
  begin = () => {
    if (started || disposed || paused) return;
    started = true;
    const context: ExternalGameContext = {
      host: runtime.host,
      signal: abort.signal,
      isPaused: () => paused,
      firstFrame() {
        if (firstFrame || disposed) return;
        firstFrame = true;
        runtime.hooks.ready = true;
        window.dispatchEvent(new Event('gm-frame-ready'));
        runtime.send('load.progress', { phase: 'ready', loaded: 1, total: 1, cachedBytes: 0 });
        const entries =
          typeof performance.getEntriesByType === 'function'
            ? (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
            : [];
        runtime.send('load.done', loadReport(performance.now() - startedAt, entries));
      },
    };
    try {
      Promise.resolve(adapter.start(context)).catch(reportFailure);
    } catch (error) {
      reportFailure(error);
    }
  };
  active = true;
  begin();
  return runtime;
}
