// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameManifest } from '@ogm/contracts';
import { gmBuildArtifacts } from './index.js';

const roots: string[] = [];

function game() {
  const root = mkdtempSync(join(tmpdir(), 'gm-ui-library-'));
  roots.push(root);
  const design = join(root, 'design');
  mkdirSync(design);
  writeFileSync(join(design, 'level.json'), JSON.stringify({ schemaVersion: 1, globals: {}, entities: {} }));
  writeFileSync(
    join(root, 'assets.lock.json'),
    JSON.stringify({ version: 1, family: 'pixel-art', pov: 'side', assets: [] }),
  );
  const manifest = JSON.parse(
    readFileSync(join(process.cwd(), '../contracts/fixtures/game.v1.json'), 'utf8'),
  ) as GameManifest;
  return { root, design, manifest };
}

function build(input: ReturnType<typeof game>) {
  const files = new Map<string, string | Uint8Array>();
  gmBuildArtifacts({ manifest: input.manifest, designDir: input.design }).generateBundle.call({
    emitFile(file) {
      files.set(file.fileName, file.source);
      return file.fileName;
    },
  });
  return files;
}

function pointer(design: string, gallery: unknown) {
  writeFileSync(join(design, 'ui-library.json'), JSON.stringify({ gallery }));
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('published game UI library', () => {
  it('emits the gallery and its adjacent assets byte-for-byte, with the entry in the manifest', () => {
    const input = game();
    mkdirSync(join(input.design, 'ui/assets'), { recursive: true });
    pointer(input.design, 'design/ui/States.dc.html');
    writeFileSync(join(input.design, 'ui/States.dc.html'), '<link href="cellar.css"><img src="assets/chip.png">');
    writeFileSync(join(input.design, 'ui/cellar.css'), '.chip { color: red }');
    writeFileSync(join(input.design, 'ui/cellar.css.map'), 'source map');
    writeFileSync(join(input.design, 'ui/assets/chip.png'), Buffer.from([0, 255, 35, 128]));
    const files = build(input);
    expect(JSON.parse(String(files.get('manifest.json'))).uiLibrary).toBe('ui-library/States.dc.html');
    expect(String(files.get('ui-library/States.dc.html'))).toContain('cellar.css');
    expect(String(files.get('ui-library/cellar.css'))).toContain('.chip');
    expect(Buffer.from(files.get('ui-library/assets/chip.png')!)).toEqual(Buffer.from([0, 255, 35, 128]));
    expect(files.has('ui-library/ui-library.json')).toBe(false);
    expect(files.has('ui-library/cellar.css.map')).toBe(false);
    const unchanged = build(game());
    expect(JSON.parse(String(unchanged.get('manifest.json')))).not.toHaveProperty('uiLibrary');
    expect([...unchanged.keys()].some((name) => name.startsWith('ui-library/'))).toBe(false);
  });

  it.each([
    'design/ui/missing.html',
    '../escape.html',
    '/tmp/escape.html',
    'design/level.json',
    'design/ui/../else.html',
  ])('rejects an unsafe or missing gallery: %s', (path) => {
    const input = game();
    pointer(input.design, path);
    expect(() => build(input)).toThrow(/ui.library/i);
  });

  it('rejects malformed declarations instead of silently publishing an incomplete gallery', () => {
    const input = game();
    writeFileSync(join(input.design, 'ui-library.json'), '{');
    expect(() => build(input)).toThrow(/ui.library/i);
  });

  it('does not copy linked files or folders from outside the gallery', () => {
    const input = game();
    mkdirSync(join(input.design, 'ui'));
    pointer(input.design, 'design/ui/index.html');
    writeFileSync(join(input.design, 'ui/index.html'), 'gallery');
    symlinkSync(join(input.root, 'assets.lock.json'), join(input.design, 'ui/elsewhere.json'));
    expect(() => build(input)).toThrow(/ui.library/i);
  });
});
