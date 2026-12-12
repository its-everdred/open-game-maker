import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { expect, it } from 'vitest';

import { gm, tempDir } from './helpers.js';

const core = fileURLToPath(new URL('../../../', import.meta.url));
const cli = new URL('../dist/index.js', import.meta.url);
const run = promisify(execFile);

/** Point the fixture at the Core packages and tools from the browser job's frozen workspace install. */
function linkCore(game: string): void {
  const modules = join(game, 'node_modules');
  const templateModules = 'templates/game-2d/node_modules';
  const dependencies = {
    '@gm/sdk': 'packages/sdk',
    '@ogm/contracts': 'packages/contracts',
    '@ogm/gm-cli': 'packages/gm-cli',
    esbuild: 'packages/gm-cli/node_modules/esbuild',
    vite: `${templateModules}/vite`,
    zod: `${templateModules}/zod`,
    '.bin/vite': `${templateModules}/vite/bin/vite.js`,
  };
  for (const [name, dependency] of Object.entries(dependencies)) {
    const target = join(modules, name);
    mkdirSync(dirname(target), { recursive: true });
    symlinkSync(join(core, dependency), target);
  }
  writeFileSync(join(modules, '.bin/gm'), `#!/usr/bin/env node\nimport(${JSON.stringify(cli.href)});\n`, {
    mode: 0o755,
  });
}

it('checks, plays, and exports a newly scaffolded portable game', async () => {
  const root = tempDir('gm-portable-template-');
  const instance = join(root, 'games-instance');
  const game = join(instance, 'games/latchlight');
  const init = await gm(['instance', 'init', instance], { cwd: root });
  expect(init.code, init.err.join('\n')).toBe(0);
  const created = await gm(['new', 'game-portable-2d', 'latchlight'], { cwd: instance });
  expect(created.code, created.err.join('\n')).toBe(0);
  linkCore(game);

  const checked = await gm(['check', 'portable', '--json'], { cwd: game });
  expect(checked.code, checked.err.join('\n')).toBe(0);
  expect(JSON.parse(checked.out.join('\n'))).toMatchObject({ ok: true });
  await run('pnpm', ['run', 'build:profiles'], { cwd: game, timeout: 90_000 });
  for (const [profile, dist, lanes] of [
    ['web', 'dist-profile', 1],
    ['mini', 'dist-mini', 2],
    ['deck', 'dist-profile', 2],
  ] as const) {
    const verified = await gm(['verify', 'profile', profile, '--dist', dist], { cwd: game });
    expect(verified.code, [...verified.out, ...verified.err].join('\n')).toBe(0);
    const report = JSON.parse(readFileSync(join(game, `shots/profile/${profile}/profile-report.json`), 'utf8'));
    expect(report).toMatchObject({ profile, verdict: 'pass', errors: [] });
    expect(report.lanes).toHaveLength(lanes);
    for (const lane of report.lanes) expect(lane).toMatchObject({ verdict: 'pass', skipped: 0, errors: [] });
  }
  const exported = await run('pnpm', ['run', 'test:mini-export'], { cwd: game, timeout: 30_000 });
  expect(exported.stdout).toMatch(/Mini export uses \d+ bytes/);
}, 420_000);
