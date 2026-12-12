import { access, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { portableBundleSchema } from '@ogm/contracts';
import { describe, expect, it } from 'vitest';

import { gm } from './helpers.js';
import { markerId, markerPack, portableFixture } from './portable-export-fixture.js';

describe('gm export --profile', () => {
  it('assembles the Mini script, selected assets and resolved manifest', async () => {
    const fixture = await portableFixture();
    const out = join(fixture.cwd, 'bundle');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd: fixture.cwd });
    expect(result.out.join('\n')).toBeTruthy();
    expect(result.code, result.out.join('\n')).toBe(0);
    expect(JSON.parse(result.out[0]!)).toMatchObject({ ok: true, outputDir: out });
    const manifest = portableBundleSchema.parse(JSON.parse(await readFile(join(out, 'portable.json'), 'utf8')));
    expect(manifest).toMatchObject({ entry: 'game/game.js', profile: 'mini', slug: 'portable-signals', kind: 'ogm' });
    expect(await readdir(join(out, 'game/files'))).toEqual([fixture.miniName]);
    expect(await readFile(join(out, 'game/files', fixture.miniName))).toEqual(fixture.icon);
    const script = await readFile(join(out, 'game/game.js'), 'utf8');
    expect(script).toContain(`./files/${fixture.miniName}`);
    expect(script).not.toContain('/a/');
    const assets = await readFile(join(out, 'game/assets/manifest.json'), 'utf8');
    expect(assets).toContain(`../files/${fixture.miniName}`);
    expect(assets).not.toContain(fixture.desktopName);
    expect(assets).not.toContain('/a/');
  });

  it('refuses the private asset by id and pack without creating output', async () => {
    const { cwd } = await portableFixture({ privateAsset: true });
    const out = join(cwd, 'bundle');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd });
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain(markerId);
    expect(result.out.join('\n')).toContain(markerPack);
    await expect(access(out)).rejects.toThrow();
  });

  it('refuses a mismatched selected asset before promoting the bundle', async () => {
    const { cwd, miniName } = await portableFixture();
    const out = join(cwd, 'bundle');
    await writeFile(join(cwd, 'public/a', miniName), 'changed');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd });
    expect(result.code).toBe(1);
    expect(result.out.join('\n')).toContain(`asset differs from its generated inventory: ${miniName}`);
    await expect(access(out)).rejects.toThrow();
  });

  it('builds missing Mini assets in a private copy and leaves the source tree intact', async () => {
    const { cwd } = await portableFixture();
    await rm(join(cwd, 'public/a'), { recursive: true });
    await rm(join(cwd, 'public/assets'), { recursive: true });
    await writeFile(
      join(cwd, 'src/main.mini.js'),
      `import assets from '../public/assets/manifest.json';
globalThis.tick = () => Object.keys(assets.files).length;`,
    );
    const out = join(cwd, 'bundle');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd });
    expect(result.code, result.out.join('\n')).toBe(0);
    const files = await readdir(join(out, 'game/files'));
    expect(files).toHaveLength(1);
    expect(await readFile(join(out, 'game/game.js'), 'utf8')).toContain(`./files/${files[0]}`);
    await expect(access(join(cwd, 'public/assets'))).rejects.toThrow();
    await expect(access(join(cwd, 'public/a'))).rejects.toThrow();
  });

  it('preserves an existing output directory', async () => {
    const { cwd } = await portableFixture({ rom: true });
    const out = join(cwd, 'bundle');
    await mkdir(out);
    await writeFile(join(out, 'existing.txt'), 'keep this file');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd });
    expect(result.code).toBe(1);
    expect(await readdir(out)).toEqual(['existing.txt']);
    expect(await readFile(join(out, 'existing.txt'), 'utf8')).toBe('keep this file');
  });

  it('keeps native GBA cart and SRAM bytes together', async () => {
    const fixture = await portableFixture({ rom: true });
    const out = join(fixture.cwd, 'bundle');
    const result = await gm(['export', '--profile', 'mini', '--out', out, '--json'], { cwd: fixture.cwd });
    expect(result.code, result.out.join('\n')).toBe(0);
    const manifest = portableBundleSchema.parse(JSON.parse(await readFile(join(out, 'portable.json'), 'utf8')));
    expect(manifest).toMatchObject({
      kind: 'rom',
      entry: 'game/fixture.gba',
      rom: { file: 'fixture.gba', sram: 'srm' },
    });
    expect(await readFile(join(out, 'game/fixture.gba'))).toEqual(fixture.cart);
    expect(await readFile(join(out, 'game/fixture.srm'))).toEqual(fixture.save);
  });
});
