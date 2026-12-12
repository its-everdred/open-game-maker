import type { ActionFrame, ActionValue, PlayerSettings, Viewport } from '@ogm/contracts';

import type { ExternalMemfs, ExternalStorage } from '../external/storage.js';
import type { ShimHostV1, ShimRuntimeV1 } from '../shim-core/index.js';
import { emscriptenConfigV1Schema, type EmscriptenBindingV1, type EmscriptenConfigV1 } from './config.js';

export const emscriptenCapabilities = { input: true, audio: true, saves: false } as const;

export type EmscriptenRuntimeV1 = ShimRuntimeV1<never, typeof emscriptenCapabilities> & {
  /** Settles after compilation, preload, and the first invocation of main. */
  readonly startup: Promise<void>;
};

interface EmscriptenModule {
  readonly FS?: ExternalMemfs;
  callMain(args: readonly string[]): number | void;
  _ogm_emscripten_configure(virtualPad: number): void;
  _ogm_emscripten_pause(paused: number): void;
  _ogm_emscripten_audio_backend(): number;
  _ogm_emscripten_audio(gain: number, paused: number): void;
  _ogm_emscripten_resize(width: number, height: number): void;
  _ogm_emscripten_dispose(): void;
  _ogm_sdl_key(scancode: number, keycode: number, down: number): void;
  _ogm_sdl_pad_button(button: number, down: number): void;
  _ogm_sdl_pad_axis(axis: number, value: number): void;
}

interface FactoryOptions {
  canvas: HTMLCanvasElement;
  noInitialRun: true;
  locateFile(path: string): string;
  monitorRunDependencies(remaining: number): void;
  onAbort(reason: unknown): void;
  ogmFramePresented(): void;
  ogmSaveCheckpoint(): void;
}

type LoadFactory = (url: string) => Promise<{ default(options: FactoryOptions): Promise<EmscriptenModule> }>;
type ShimInputFrame = Pick<ActionFrame, 'actions' | 'playerIndex' | 'cancelPending'>;

interface BootOptions {
  loadFactory?: LoadFactory;
  storage?: Pick<ExternalStorage, 'attachMemfs'>;
  onRenderedFrame?(): void;
  onSaveCheckpoint?(): void;
}

const bridgeExports = [
  'callMain',
  '_ogm_emscripten_configure',
  '_ogm_emscripten_pause',
  '_ogm_emscripten_audio_backend',
  '_ogm_emscripten_audio',
  '_ogm_emscripten_resize',
  '_ogm_emscripten_dispose',
  '_ogm_sdl_key',
  '_ogm_sdl_pad_button',
  '_ogm_sdl_pad_axis',
] as const;

const canvasMarker = 'data-ogm-emscripten-canvas';

export function bootEmscripten(
  raw: EmscriptenConfigV1,
  host: ShimHostV1<never>,
  options: BootOptions = {},
): EmscriptenRuntimeV1 & { dispatchInput(frame: ShimInputFrame): void } {
  const config = emscriptenConfigV1Schema.parse(raw);
  const { storage } = options;
  const loadFactory: LoadFactory = options.loadFactory ?? ((url) => import(/* @vite-ignore */ url));
  if (Boolean(config.save) !== Boolean(storage) || host.startupRestore) {
    throw new Error('Emscripten startup restore requires the shared shim save backend');
  }
  const element = document.getElementById(config.canvasId);
  if (!(element instanceof HTMLCanvasElement)) throw new Error(`Missing Emscripten canvas: ${config.canvasId}`);
  if (document.querySelector(`[${canvasMarker}]`)) throw new Error('An Emscripten canvas is already attached');
  const canvas = element;
  const styleBefore = canvas.getAttribute('style');
  const base = new URL(`${config.mount}/`, window.location.href);
  const factoryUrl = new URL(config.files.factory, base).href;
  const sidecars = new Map(
    [config.files.wasm, config.files.data].flatMap((path) =>
      path ? [[path.split('/').at(-1)!, new URL(path, base).href]] : [],
    ),
  );
  const bindings = new Map(Object.entries(config.input));
  const pressed = new Map<string, readonly [number, number]>();
  const unsubs: (() => void)[] = [];
  let module: EmscriptenModule | undefined;
  let paused = false;
  let started = false;
  let disposed = false;
  let presented = false;
  let nativeSizeApplied = false;
  let volume = 1;
  let releaseStart: (() => void) | undefined;
  let latestViewport = host.viewport.current();

  function releaseInput() {
    if (module) {
      for (const action of pressed.keys()) applyBinding(module, bindings.get(action)!, 0, 0);
    }
    pressed.clear();
  }

  function updateViewport(view: Viewport) {
    latestViewport = view;
    const size = fitCanvas(view, config.viewport);
    if (!size) return;
    const changed = canvas.width !== size.backingWidth || canvas.height !== size.backingHeight;
    if (started && module && (changed || !nativeSizeApplied)) {
      module._ogm_emscripten_resize(size.backingWidth, size.backingHeight);
      nativeSizeApplied = true;
    }
    if (canvas.width !== size.backingWidth) canvas.width = size.backingWidth;
    if (canvas.height !== size.backingHeight) canvas.height = size.backingHeight;
    Object.assign(canvas.style, {
      position: 'fixed',
      left: `${size.left}px`,
      top: `${size.top}px`,
      width: `${size.width}px`,
      height: `${size.height}px`,
    });
  }

  function setAudio() {
    module?._ogm_emscripten_audio(paused ? 0 : volume, Number(paused));
  }

  function setVolume(settings: PlayerSettings) {
    volume = settings.mute ? 0 : Math.max(0, Math.min(1, Number.isFinite(settings.volume) ? settings.volume : 0));
    setAudio();
  }

  function dispatchInput(frame: ShimInputFrame) {
    if (disposed || paused || !started || !module || frame.playerIndex !== 0) return;
    if (frame.cancelPending) {
      releaseInput();
      return;
    }
    for (const [action, value] of Object.entries(frame.actions)) {
      const binding = bindings.get(action);
      if (!binding) continue;
      const [x, y] = inputValue(binding, value);
      const [oldX, oldY] = pressed.get(action) ?? [0, 0];
      if (oldX === x && oldY === y) continue;
      applyBinding(module, binding, x, y);
      if (x === 0 && y === 0) pressed.delete(action);
      else pressed.set(action, [x, y]);
    }
  }

  function setPaused(value: boolean) {
    if (disposed || paused === value) return;
    paused = value;
    try {
      if (paused) {
        try {
          releaseInput();
        } finally {
          if (started) module?._ogm_emscripten_pause(1);
        }
        setAudio();
      } else {
        setAudio();
        if (started) module?._ogm_emscripten_pause(0);
        releaseStart?.();
      }
    } catch (error) {
      fail();
      throw error;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    releaseStart?.();
    const closing = module;
    let failure: { error: unknown } | undefined;
    for (const cleanup of [...unsubs.splice(0), releaseInput, () => closing?._ogm_emscripten_dispose()]) {
      try {
        cleanup();
      } catch (error) {
        failure ??= { error };
      }
    }
    module = undefined;
    pressed.clear();
    canvas.removeAttribute(canvasMarker);
    if (styleBefore === null) canvas.removeAttribute('style');
    else canvas.setAttribute('style', styleBefore);
    if (failure) throw failure.error;
  }

  function fail() {
    if (disposed) return;
    try {
      host.reportError?.(presented ? 'runtime' : 'startup');
    } catch {
      // Host reporting cannot prevent teardown.
    }
    try {
      dispose();
    } catch {
      // Retain the original engine failure.
    }
  }

  try {
    canvas.setAttribute(canvasMarker, '');
    updateViewport(latestViewport);
    unsubs.push(host.viewport.onChange(updateViewport));
    unsubs.push(host.settings.onChange(setVolume));
    unsubs.push(host.onInput(dispatchInput));
  } catch (error) {
    fail();
    throw error;
  }

  const startup = (async () => {
    host.loadProgress({ phase: 'boot', loaded: 0, total: 1, cachedBytes: 0 });
    const { default: createModule } = await loadFactory(factoryUrl);
    if (disposed) return;
    if (typeof createModule !== 'function') throw new Error('Emscripten factory must be a default ES module export');
    let largestPending = 0;
    const loaded = await createModule({
      canvas,
      noInitialRun: true,
      locateFile(path) {
        const url = sidecars.get(path);
        if (!url) throw new Error(`Undeclared Emscripten sidecar: ${path}`);
        return url;
      },
      monitorRunDependencies(remaining) {
        if (disposed || presented || !Number.isSafeInteger(remaining) || remaining < 0) return;
        largestPending = Math.max(largestPending, remaining);
        host.loadProgress({ phase: 'boot', loaded: largestPending - remaining, total: largestPending, cachedBytes: 0 });
      },
      onAbort() {
        queueMicrotask(fail);
      },
      ogmFramePresented() {
        if (disposed || paused || !started) return;
        if (!presented) {
          presented = true;
          host.ready();
        }
        options.onRenderedFrame?.();
      },
      ogmSaveCheckpoint() {
        if (!disposed && started) options.onSaveCheckpoint?.();
      },
    });
    for (const name of bridgeExports) {
      if (typeof loaded[name] !== 'function') {
        loaded._ogm_emscripten_dispose?.();
        throw new Error(`Missing Emscripten bridge export: ${name}`);
      }
    }
    if (disposed) {
      loaded._ogm_emscripten_dispose();
      return;
    }
    module = loaded;
    if (storage) {
      if (!loaded.FS) throw new Error('Missing Emscripten MEMFS export');
      // The external session has already accepted the host restore. Attach after preload and before main.
      storage.attachMemfs(loaded.FS);
    }
    if (loaded._ogm_emscripten_audio_backend() !== Number(config.audio === 'openal')) {
      throw new Error(`Emscripten audio backend does not match config: ${config.audio}`);
    }
    const hasVirtualPad = [...bindings.values()].some((binding) => binding.kind !== 'key');
    loaded._ogm_emscripten_configure(Number(hasVirtualPad));
    while (paused && !disposed) await new Promise<void>((resolve) => (releaseStart = resolve));
    releaseStart = undefined;
    if (disposed) return;
    setAudio();
    started = true;
    const status = loaded.callMain(config.args ?? []);
    if (status !== undefined && status !== 0) throw new Error(`Emscripten main exited with status ${status}`);
    if (!disposed) updateViewport(latestViewport);
  })().catch((error: unknown) => {
    fail();
    throw error;
  });
  // The owner can await startup after attaching its pause/teardown hooks.
  void startup.catch(() => undefined);
  return { startup, setPaused, dispatchInput, setVolume, dispose };
}

function inputValue(binding: EmscriptenBindingV1, value: ActionValue): readonly [number, number] {
  if (binding.kind === 'key' || binding.kind === 'pad-button') return [Number(value === true), 0];
  if (binding.kind === 'pad-axis') return [typeof value === 'number' ? sdlAxis(value) : 0, 0];
  return typeof value === 'object' && value !== null ? [sdlAxis(value.x), sdlAxis(value.y)] : [0, 0];
}

function sdlAxis(value: number) {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(-1, Math.min(1, value));
  return Math.round(clamped * (clamped < 0 ? 32768 : 32767));
}

function applyBinding(module: EmscriptenModule, binding: EmscriptenBindingV1, x: number, y: number) {
  switch (binding.kind) {
    case 'key':
      module._ogm_sdl_key(binding.scancode, binding.keycode, x);
      break;
    case 'pad-button':
      module._ogm_sdl_pad_button(binding.button, x);
      break;
    case 'pad-axis':
      module._ogm_sdl_pad_axis(binding.axis, x);
      break;
    case 'pad-stick':
      module._ogm_sdl_pad_axis(binding.xAxis, x);
      module._ogm_sdl_pad_axis(binding.yAxis, y);
      break;
  }
}

function fitCanvas(view: Viewport, screen: EmscriptenConfigV1['viewport']) {
  const { top, left, bottom, right } = view.safe;
  if (![view.w, view.h, top, left, bottom, right].every((value) => Number.isFinite(value) && value >= 0)) return;
  const availableWidth = view.w - left - right;
  const availableHeight = view.h - top - bottom;
  const fit = Math.min(availableWidth / screen.width, availableHeight / screen.height);
  if (fit <= 0) return;
  const width = screen.width * fit;
  const height = screen.height * fit;
  const dpr = Math.min(2, Number.isFinite(view.dpr) && view.dpr > 0 ? view.dpr : 1);
  return {
    width,
    height,
    left: left + (availableWidth - width) / 2,
    top: top + (availableHeight - height) / 2,
    backingWidth: Math.max(1, Math.floor(width * dpr)),
    backingHeight: Math.max(1, Math.floor(height * dpr)),
  };
}
