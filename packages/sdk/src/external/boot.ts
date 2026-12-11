import type { GameInstance, GameManifest, HostApi, PlayerSettings, Viewport } from '@ogm/contracts';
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
  /** Attach the canvas if the game creates it during startup. */
  attachCanvas(canvas: HTMLCanvasElement): void;
  /** Check this after asynchronous startup before advancing the simulation. */
  isPaused(): boolean;
  signal: AbortSignal;
}

/** Game-specific hooks. The game must pause simulation, workers and audio, and hide its duplicate pause menu. */
export interface ExternalGameAdapter {
  start(context: ExternalGameContext): void | Promise<void>;
  /** Safe as soon as start is called, including while its promise is pending. */
  pause(): void;
  resume(): void;
  dispose(): void;
  input: ExternalInput;
  settings?(settings: PlayerSettings): void;
  viewport?(viewport: Viewport): void;
  /** JSON-safe simulation state including a running tick, for pause conformance only. */
  state?(): unknown;
}

export interface ExternalGameOptions {
  manifest: GameManifest;
  adapter: ExternalGameAdapter;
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
export async function bootExternalGame(options: ExternalGameOptions): Promise<Runtime<EmptyDesign, unknown>> {
  const { adapter } = options;
  if (options.manifest.saves) throw new Error('External saves require a game-specific save integration');
  if (options.manifest.deterministic) throw new Error('External replay requires a game-specific restore integration');
  if (options.manifest.net) throw new Error('External multiplayer requires a game-specific network integration');
  if (options.manifest.scenarios?.length) throw new Error('External scenarios require a game-specific integration');
  const manifest: GameManifest = {
    ...options.manifest,
    inputs: {
      ...options.manifest.inputs,
      ...(adapter.input.pauseAction ? { externalPauseAction: adapter.input.pauseAction } : {}),
    },
    capabilities: [
      ...new Set([
        ...options.manifest.capabilities.filter((capability) => capability !== 'external-state-probe'),
        'external-game',
        'no-snapshot',
        ...(adapter.state ? ['external-state-probe'] : []),
      ]),
    ],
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
  let initialized = false;
  let active = false;
  let disposed = false;
  let lastSettings: PlayerSettings | undefined;
  let lastViewport: Viewport | undefined;
  let begin = () => {};
  let release = () => {};
  let cleanup = () => {};
  const module = {
    manifest,
    designSchema: emptyDesign,
    controls: [],
    async mount(host: HostApi): Promise<GameInstance<EmptyDesign, unknown>> {
      const restoreReaders = adapter.input.disableNativeReaders();
      const stopSettings = host.settings.onChange((settings) => {
        lastSettings = settings;
        if (initialized) adapter.settings?.(settings);
      });
      const stopViewport = host.viewport.onChange((viewport) => {
        lastViewport = viewport;
        if (initialized) adapter.viewport?.(viewport);
      });
      cleanup = () => {
        stopSettings();
        stopViewport();
        restoreReaders();
      };
      return {
        pause() {
          paused = true;
          if (initialized) release();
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
          if (initialized) release();
          try {
            adapter.dispose();
          } finally {
            cleanup();
          }
        },
        applyDesign: () => 'live',
        canSaveNow: () => false,
        serialize: () => ({ saveSchemaVersion: 1, data: initialized && adapter.state ? adapter.state() : null }),
        restore: () => {
          throw new Error('External snapshots are not supported by this adapter');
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
  let runtime: Runtime<EmptyDesign, unknown>;
  try {
    runtime = await boot(module, {
      hostOrigin: options.hostOrigin ?? (window.parent === window ? location.origin : undefined),
      build: options.build,
      headless: true,
    });
  } catch (error) {
    abort.abort();
    cleanup();
    throw error;
  }
  runtime.hooks.ready = false;
  runtime.send('load.progress', { phase: 'boot', loaded: 0, total: 1, cachedBytes: 0 });
  const canPause = runtime.host.capabilities.has('host.pause');
  const canResumeMenu = runtime.host.capabilities.has('host.menuResume');
  const input = createExternalInput(
    manifest,
    adapter.input,
    canPause && canResumeMenu ? () => runtime.host.requestPause?.() : undefined,
    () => runtime.localPlayerIndex,
  );
  release = input.release;
  const attachCanvas = (canvas?: HTMLCanvasElement) => {
    if (disposed) return;
    runtime.attachInput({
      canvas,
      capturePointer: false,
      captureTouch: false,
      mapping: { keyboard: manifest.controlBindings ?? {}, touch: 'tap', gamepad: {}, pointerLock: false },
    });
  };
  attachCanvas(options.canvas);
  runtime.onPausedHostInput(input.observePaused);
  runtime.onStep((_dt, frames) => {
    if (!initialized) return;
    input.step();
    for (const frame of frames) input.accept(frame);
  });
  let escapeHeld = false;
  const onKey = (event: KeyboardEvent) => {
    const bindings = lastSettings?.keyboardBindings ?? manifest.controlBindings ?? {};
    if (adapter.input.pauseAction && bindings[event.code] === adapter.input.pauseAction) {
      if (event.type === 'keyup') input.observeKeyboard(false);
      else if (runtime.clock.paused) input.observeKeyboard(true);
      else if (!event.repeat) input.observeKeyboard(false);
    }
    if (!canPause || event.code !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'keydown') {
      if (!escapeHeld && !event.repeat) runtime.host.requestPause?.();
      escapeHeld = true;
    } else escapeHeld = false;
  };
  const onBlur = () => {
    escapeHeld = false;
  };
  const onMenuResume = () => {
    if (initialized) input.menuResume();
  };
  const onPageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) runtime.dispose();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('blur', onBlur);
  window.addEventListener('gm-menu-resume', onMenuResume);
  window.addEventListener('pagehide', onPageHide);
  let last: number | undefined;
  let frame = 0;
  const tick = (now: number) => {
    if (disposed) return;
    runtime.clock.advance(last === undefined ? 0 : Math.min(50, Math.max(0, now - last)));
    if (initialized && firstFrameSignaled && !runtime.clock.paused) runtime.render();
    last = now;
    frame = requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  const previousCleanup = cleanup;
  cleanup = () => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('gm-menu-resume', onMenuResume);
    window.removeEventListener('pagehide', onPageHide);
    previousCleanup();
  };
  let frameObserved = false;
  let firstFrameSignaled = false;
  const announceFirstFrame = () => {
    if (!frameObserved || !initialized || firstFrameSignaled || disposed) return;
    firstFrameSignaled = true;
    runtime.hooks.ready = true;
    window.dispatchEvent(new Event('gm-frame-ready'));
    runtime.send('load.progress', { phase: 'ready', loaded: 1, total: 1, cachedBytes: 0 });
    const entries =
      typeof performance.getEntriesByType === 'function'
        ? (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        : [];
    runtime.send('load.done', loadReport(performance.now() - startedAt, entries));
  };
  const reportFailure = (error: unknown) => {
    if (!disposed) {
      const send = runtime.send as (type: string, payload: unknown) => void;
      send('error', { code: 'runtime_failed', message: String(error).slice(0, 500) });
    }
  };
  const finishStart = () => {
    if (disposed) return;
    try {
      if (lastSettings) adapter.settings?.(lastSettings);
      if (lastViewport) adapter.viewport?.(lastViewport);
      initialized = true;
      announceFirstFrame();
    } catch (error) {
      reportFailure(error);
    }
  };
  begin = () => {
    if (started || disposed || paused) return;
    started = true;
    const context: ExternalGameContext = {
      host: runtime.host,
      signal: abort.signal,
      attachCanvas,
      isPaused: () => paused,
      firstFrame() {
        frameObserved = true;
        announceFirstFrame();
      },
    };
    try {
      const starting = adapter.start(context);
      if (starting) void starting.then(finishStart, reportFailure);
      else finishStart();
    } catch (error) {
      reportFailure(error);
    }
  };
  active = true;
  begin();
  return runtime;
}
