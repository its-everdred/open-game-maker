import { describe, expect, it, vi } from 'vitest';

import { missingWasmRequirement } from './wasm-runtime.js';

describe('WebAssembly runtime requirements', () => {
  it('accepts an available single-thread runtime and checks real feature modules', () => {
    expect(missingWasmRequirement({ family: 'emscripten', features: ['simd', 'bulk-memory'] })).toBeUndefined();
  });

  it('refuses missing WebAssembly, features and isolation before loading an engine', () => {
    expect(missingWasmRequirement({ family: 'wasm' }, { WebAssembly: undefined })).toBe('WebAssembly');
    expect(
      missingWasmRequirement(
        { family: 'wasm', features: ['simd'] },
        {
          WebAssembly: { validate: () => false },
        },
      ),
    ).toBe('simd');
    expect(
      missingWasmRequirement(
        { family: 'wasm', threads: true },
        {
          WebAssembly,
          crossOriginIsolated: false,
          SharedArrayBuffer,
        },
      ),
    ).toBe('threads');
    expect(
      missingWasmRequirement(
        { family: 'wasm', threads: true },
        {
          WebAssembly,
          crossOriginIsolated: true,
          SharedArrayBuffer: undefined,
        },
      ),
    ).toBe('threads');
  });

  it('checks for a working WebGL2 context and releases the probe', () => {
    const loseContext = vi.fn();
    const document = { createElement: () => ({ getContext: () => ({ getExtension: () => ({ loseContext }) }) }) };
    expect(missingWasmRequirement({ family: 'wasm', webgl2: true }, { WebAssembly, document })).toBeUndefined();
    expect(loseContext).toHaveBeenCalledOnce();
    expect(
      missingWasmRequirement(
        { family: 'wasm', webgl2: true },
        {
          WebAssembly,
          document: { createElement: () => ({ getContext: () => null }) },
        },
      ),
    ).toBe('webgl2');
  });
});
