import type { GameManifest } from '@ogm/contracts';

import { withShimManifestDefaults, type ShimAdapterV1, type ShimHostV1 } from '../shim-core/index.js';
import { emscriptenConfigV1Schema, emscriptenPauseAction, type EmscriptenConfigV1 } from './config.js';
import { createEmscriptenExternalAdapter } from './external.js';
import { bootEmscripten, emscriptenCapabilities } from './runtime.js';

export const emscriptenAdapter = {
  family: 'emscripten',
  protocolVersion: 1,
  capabilities: emscriptenCapabilities,
  configureManifest(manifest: GameManifest, raw: EmscriptenConfigV1) {
    const config = emscriptenConfigV1Schema.parse(raw);
    const actions = Object.fromEntries(
      Object.entries(config.input).map(
        ([action, binding]) =>
          [action, binding.kind === 'pad-axis' ? 'axis' : binding.kind === 'pad-stick' ? 'stick' : 'button'] as const,
      ),
    );
    return withShimManifestDefaults(manifest, { actions: { ...actions, [emscriptenPauseAction]: 'button' } });
  },
  boot(config: EmscriptenConfigV1, host: ShimHostV1<never>) {
    return bootEmscripten(config, host);
  },
} satisfies ShimAdapterV1<EmscriptenConfigV1, never, typeof emscriptenCapabilities>;

/** Use with bootExternalGame when the configured game needs host-owned persistent files. */
export function createEmscriptenGameAdapter(config: EmscriptenConfigV1) {
  return createEmscriptenExternalAdapter(config);
}

export { emscriptenConfigV1Schema, type EmscriptenConfigV1 } from './config.js';
export type { EmscriptenRuntimeV1 } from './runtime.js';
