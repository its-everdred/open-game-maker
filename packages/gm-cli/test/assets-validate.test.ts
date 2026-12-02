import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Document, NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { gm, tempDir } from './helpers.js';

async function triangle(dir: string): Promise<string> {
  const document = new Document();
  const buffer = document.createBuffer();
  const position = document
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
    .setBuffer(buffer);
  const mesh = document.createMesh('tri').addPrimitive(document.createPrimitive().setAttribute('POSITION', position));
  document.createScene().addChild(document.createNode('tri').setMesh(mesh));
  const path = join(dir, 'tri.glb');
  writeFileSync(path, await new NodeIO().writeBinary(document));
  return path;
}

describe('gm assets validate', () => {
  it('passes a well-formed GLB and fails a broken one with the validator code', async () => {
    const cwd = tempDir();
    await triangle(cwd);
    const good = await gm(['assets', 'validate', 'tri.glb'], { cwd });
    expect(good.code).toBe(0);
    expect(good.out[0]).toMatch(/^ok {2}tri\.glb {2}0 errors/u);

    writeFileSync(
      join(cwd, 'bad.gltf'),
      JSON.stringify({ asset: { version: '2.0' }, scene: 3, nodes: [{ mesh: 7 }], scenes: [{ nodes: [0] }] }),
    );
    const bad = await gm(['assets', 'validate', 'bad.gltf'], { cwd });
    expect(bad.code).toBe(1);
    expect(bad.out.join('\n')).toContain('UNRESOLVED_REFERENCE');
  });

  it('reads external buffers beside a .gltf and reports a missing one', async () => {
    const cwd = tempDir();
    writeFileSync(
      join(cwd, 'ext.gltf'),
      JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'missing.bin', byteLength: 12 }] }),
    );
    const result = await gm(['assets', 'validate', 'ext.gltf', '--json'], { cwd });
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain('IO_ERROR');
  });
});
