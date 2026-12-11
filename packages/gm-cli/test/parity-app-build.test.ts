import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { APP_BUILD_RECEIPT, verifiedAppBuild } from '../src/look/parity-app-build.js';
import { buildFingerprint } from '../src/look/parity-build.js';
import { gm, tempDir } from './helpers.js';

it('records a successful app build against its clean head and invalidates it when the build changes', async () => {
  const root = tempDir('gm-app-build-');
  try {
    mkdirSync(join(root, 'apps/web'), { recursive: true });
    writeFileSync(join(root, '.gitignore'), 'dist/\n');
    writeFileSync(join(root, 'package.json'), '{"private":true}');
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n');
    writeFileSync(
      join(root, 'apps/web/package.json'),
      JSON.stringify({ name: '@ogm/web', scripts: { build: 'node build.mjs' } }),
    );
    writeFileSync(
      join(root, 'apps/web/build.mjs'),
      "import {mkdirSync,writeFileSync} from 'node:fs'; mkdirSync('dist',{recursive:true}); writeFileSync('dist/index.html','built app');",
    );
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    git('init');
    git('add', '.');
    git('commit', '-m', 'fixture');
    const head = git('rev-parse', 'HEAD');
    const built = await gm(['design', 'app-build'], { cwd: root });
    expect(built.code, built.err.join('\n')).toBe(0);
    const dist = join(root, 'apps/web/dist');
    const receipt = JSON.parse(readFileSync(join(dist, APP_BUILD_RECEIPT), 'utf8'));
    expect(receipt).toMatchObject({ version: 1, head });
    expect(verifiedAppBuild(dist, head, buildFingerprint(dist, APP_BUILD_RECEIPT))).toBe(true);
    writeFileSync(join(dist, 'index.html'), 'stale or modified build');
    expect(verifiedAppBuild(dist, head, buildFingerprint(dist, APP_BUILD_RECEIPT))).toBe(false);
    writeFileSync(join(root, 'apps/web/build.mjs'), '// uncommitted build change');
    const dirty = await gm(['design', 'app-build'], { cwd: root });
    expect(dirty.code).toBe(1);
    expect(dirty.err.join('\n')).toContain('needs a clean source tree');
    expect(existsSync(join(dist, APP_BUILD_RECEIPT))).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);
