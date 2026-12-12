import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { gm, library, tempDir } from './helpers.js';

const TOOL = 't1:ogm-tools/xprite-phase@1';
const OTHER_TOOL = 't1:ogm-tools/other-snow@1';

async function setup() {
  const root = tempDir();
  execFileSync('git', ['init', '-q', root]);
  const game = join(root, 'games', 'sample-game');
  mkdirSync(game, { recursive: true });
  writeFileSync(join(game, 'gm.manifest.json'), '{}');
  writeFileSync(
    join(game, 'assets.lock.json'),
    JSON.stringify({ family: 'pixel-art', assets: [{ id: 't1:kenney-pixel-platformer/tiles@1.0' }] }),
  );
  const assets = library();
  writeFileSync(
    join(assets, 'catalog.json'),
    JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon', vendor: 'Kenney' }] }),
  );
  const env = { OGM_ASSETS_ROOT: assets };
  const preview = join(root, 'preview.png');
  writeFileSync(preview, 'preview');
  const add = await gm(
    [
      'tools',
      'add',
      'https://github.com/rhinoc/xprite-phase',
      '--offline',
      '--description',
      'Pixel-art snow and weather effects.',
      '--capability',
      'weather.snow',
      '--runtime',
      'browser',
      '--style',
      'pixel-art',
      '--license',
      'MIT',
      '--confirmed-by',
      'kevin',
      '--preview',
      preview,
    ],
    { cwd: root, env },
  );
  expect(add.code, add.err.join('\n')).toBe(0);
  const other = await gm(
    [
      'tools',
      'add',
      'https://github.com/example/other-snow',
      '--offline',
      '--description',
      'Another pixel-art snow tool.',
      '--capability',
      'weather.snow',
      '--runtime',
      'browser',
      '--style',
      'pixel-art',
      '--license',
      'MIT',
      '--confirmed-by',
      'kevin',
    ],
    { cwd: root, env },
  );
  expect(other.code, other.err.join('\n')).toBe(0);
  return { root, game, env };
}

describe('tool discovery inside a game', () => {
  it('finds tools beside a scoped and set-locked game without bypassing explicit filters', async () => {
    const { root, game, env } = await setup();
    expect((await gm(['assets', 'scope', 'include', 'pack', 'kenney-mini-dungeon'], { cwd: game, env })).code).toBe(0);

    const snow = await gm(['assets', 'search', 'snow'], { cwd: game, env });
    expect(snow.code, snow.err.join('\n')).toBe(0);
    expect(snow.out.join('\n')).toContain(TOOL);
    expect(snow.out.join('\n')).toContain(OTHER_TOOL);
    expect(snow.out.join('\n')).toContain('preview=tools/xprite-phase/preview.png');
    const json = await gm(['assets', 'search', 'snow', '--game', 'sample-game', '--json'], { cwd: root, env });
    expect(json.out.map((line) => JSON.parse(line).id)).toContain(TOOL);
    const specialist = await gm(['assets', 'search', 'snow', '--kind', 'tool/library'], { cwd: game, env });
    expect(specialist.out.join('\n')).toContain(TOOL);
    const otherPack = await gm(['assets', 'search', 'snow', '--pack', 'kenney-mini-dungeon'], { cwd: game, env });
    expect(otherPack.code).toBe(0);
    expect(otherPack.out.join('\n')).not.toContain(TOOL);
    const allowed = await gm(['assets', 'search', 'snow', '--allowed'], { cwd: game, env });
    expect(allowed.code, allowed.err.join('\n')).toBe(0);
    expect(allowed.out.join('\n')).not.toContain(TOOL);

    expect(
      (await gm(['assets', 'scope', 'exclude', 'subpack', 'ogm-tools/xprite-phase'], { cwd: game, env })).code,
    ).toBe(0);
    expect((await gm(['assets', 'search', 'snow'], { cwd: game, env })).out.join('\n')).not.toContain(TOOL);
    expect((await gm(['assets', 'scope', 'drop', 'subpack', 'ogm-tools/xprite-phase'], { cwd: game, env })).code).toBe(
      0,
    );
    expect((await gm(['assets', 'scope', 'exclude', 'pack', 'ogm-tools'], { cwd: game, env })).code).toBe(0);
    expect((await gm(['assets', 'search', 'snow'], { cwd: game, env })).out.join('\n')).not.toContain(TOOL);

    expect((await gm(['assets', 'scope', 'drop', 'pack', 'ogm-tools'], { cwd: game, env })).code).toBe(0);
    expect(
      (await gm(['assets', 'scope', 'include', 'subpack', 'ogm-tools/xprite-phase'], { cwd: game, env })).code,
    ).toBe(0);
    const narrowed = await gm(['assets', 'search', 'snow'], { cwd: game, env });
    expect(narrowed.out.join('\n')).toContain(TOOL);
    expect(narrowed.out.join('\n')).not.toContain(OTHER_TOOL);

    writeFileSync(join(game, 'assets.lock.json'), JSON.stringify({ family: 'chunky-low-poly', assets: [] }));
    expect((await gm(['assets', 'search', 'snow'], { cwd: game, env })).out.join('\n')).not.toContain(TOOL);
  }, 180_000);
});
