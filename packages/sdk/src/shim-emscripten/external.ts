import type { ExternalGameAdapter } from '../external/boot.js';
import type { ExternalInputBinding } from '../external/input.js';
import { emscriptenConfigV1Schema, emscriptenPauseAction, type EmscriptenConfigV1 } from './config.js';
import { bootEmscripten } from './runtime.js';

/** Builds the family lifecycle for the SDK's existing external game and save transport. */
export function createEmscriptenExternalAdapter(raw: EmscriptenConfigV1, boot = bootEmscripten): ExternalGameAdapter {
  const config = emscriptenConfigV1Schema.parse(raw);
  let runtime: ReturnType<typeof boot> | undefined;
  let checkpointReached = false;
  const bindings: Record<string, ExternalInputBinding> = { [emscriptenPauseAction]: () => undefined };
  for (const action of Object.keys(config.input)) {
    bindings[action] = (value, playerIndex) => {
      runtime?.dispatchInput({ playerIndex, actions: { [action]: value } });
    };
  }
  return {
    input: {
      bindings,
      pauseAction: emscriptenPauseAction,
      // The linked SDL drivers use the host bridge for keyboard and physical gamepad input.
      disableNativeReaders: () => () => undefined,
      release: () => runtime?.dispatchInput({ playerIndex: 0, actions: {}, cancelPending: true }),
    },
    ...(config.save ? { storage: { config: config.save, canCapture: () => checkpointReached } } : {}),
    async start(context) {
      const canvas = document.getElementById(config.canvasId);
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error(`Missing Emscripten canvas: ${config.canvasId}`);
      context.attachCanvas(canvas);
      runtime = boot(
        config,
        {
          capabilities: context.host.capabilities,
          viewport: context.host.viewport,
          settings: context.host.settings,
          // ExternalGameAdapter delivers the host action frames through input.bindings.
          onInput: () => () => undefined,
          loadProgress: context.progress,
          ready: context.firstFrame,
          reportError(kind) {
            if (kind === 'runtime') context.fail?.(new Error('The game engine stopped unexpectedly.'));
          },
        },
        {
          storage: context.storage,
          onRenderedFrame: context.renderedFrame,
          onSaveCheckpoint() {
            if (!context.storage) return;
            checkpointReached = true;
            context.host.events.emit('checkpoint', {});
          },
        },
      );
      runtime.setPaused(context.isPaused());
      await runtime.startup;
    },
    pause: () => runtime?.setPaused(true),
    resume: () => runtime?.setPaused(false),
    dispose() {
      const closing = runtime;
      runtime = undefined;
      checkpointReached = false;
      closing?.dispose();
    },
  };
}
