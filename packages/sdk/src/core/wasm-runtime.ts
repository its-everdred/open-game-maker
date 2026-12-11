import type { GameManifest } from '@ogm/contracts/game';

type Requirements = NonNullable<GameManifest['runtime']>;
type Scope = {
  WebAssembly?: { validate(bytes: Uint8Array<ArrayBuffer>): boolean };
  crossOriginIsolated?: boolean;
  SharedArrayBuffer?: unknown;
  document?: {
    createElement(tag: 'canvas'): {
      getContext(id: 'webgl2'): { getExtension(name: 'WEBGL_lose_context'): { loseContext(): void } | null } | null;
    };
  };
};

// Small valid modules that each use the named instruction; validate never fetches the engine.
const PROBES: Record<NonNullable<Requirements['features']>[number], Uint8Array<ArrayBuffer>> = {
  simd: new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 22, 1, 20, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 11,
  ]),
  'bulk-memory': new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 5, 3, 1, 0, 1, 10, 14, 1, 12, 0, 65, 0, 65, 0, 65, 0,
    252, 10, 0, 0, 11,
  ]),
};

/** Check in the actual frame: its isolation can differ from the app's. */
export function missingWasmRequirement(requirements: Requirements, scope: Scope = globalThis): string | undefined {
  if (typeof scope.WebAssembly?.validate !== 'function') return 'WebAssembly';
  for (const feature of requirements.features ?? []) {
    try {
      if (!PROBES[feature] || !scope.WebAssembly.validate(PROBES[feature])) return feature;
    } catch {
      return feature;
    }
  }
  if (requirements.threads && (!scope.crossOriginIsolated || typeof scope.SharedArrayBuffer !== 'function'))
    return 'threads';
  if (requirements.webgl2) {
    try {
      const context = scope.document?.createElement('canvas').getContext('webgl2');
      if (!context) return 'webgl2';
      context.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      return 'webgl2';
    }
  }
  return undefined;
}
