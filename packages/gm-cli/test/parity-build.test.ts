import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { buildFingerprint, verifyLocalBuild } from '../src/look/parity-build.js';

it('binds the whole build tree and refuses symlinks', () => {
  const root = mkdtempSync(join(tmpdir(), 'parity-build-'));
  try {
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, 'assets', 'game.js'), 'one');
    const before = buildFingerprint(root);
    writeFileSync(join(root, 'assets', 'game.js'), 'two');
    expect(buildFingerprint(root)).not.toBe(before);
    symlinkSync('game.js', join(root, 'assets', 'link.js'));
    expect(() => buildFingerprint(root)).toThrow('non-file');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('accepts only a dist that matches a clean source rebuild', () => {
  const root = mkdtempSync(join(tmpdir(), 'parity-rebuild-'));
  try {
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    mkdirSync(join(root, 'dist'));
    /* The workers' store is set outside the archived source, so only a pinned install reaches it. */
    writeFileSync(join(root, '.gitignore'), 'dist/\n.npmrc\nworker-store/\n');
    writeFileSync(join(root, '.npmrc'), `store-dir=${join(root, 'worker-store')}\n`);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { build: 'node build.mjs' } }));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    symlinkSync('package.json', join(root, 'alias.json'));
    writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
    writeFileSync(
      join(root, 'build.mjs'),
      `import {writeFileSync} from 'node:fs'; import {join} from 'node:path'; const out=process.argv[process.argv.indexOf('--outDir')+1]; writeFileSync('mutated.txt','scratch'); writeFileSync(join(out,'index.html'),'built');`,
    );
    writeFileSync(join(root, 'dist/index.html'), 'built');
    git('init');
    git('add', '-A');
    git('commit', '-m', 'fixture');
    const head = git('rev-parse', 'HEAD');
    expect(verifyLocalBuild(root, root, join(root, 'dist'), head)).toEqual({
      fingerprint: buildFingerprint(join(root, 'dist')),
    });
    expect(existsSync(join(root, 'mutated.txt'))).toBe(false);
    expect(existsSync(join(root, 'worker-store'))).toBe(true);
    writeFileSync(join(root, 'dist/index.html'), 'stale');
    expect(verifyLocalBuild(root, root, join(root, 'dist'), head)).toEqual({
      fingerprint: null,
      error: 'dist differs from the isolated build',
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 180_000);

it('reports why the offline install failed, so parity.json names the cause', () => {
  const root = mkdtempSync(join(tmpdir(), 'parity-install-'));
  try {
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, '.gitignore'), 'dist/\n');
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { 'left-pad': '1.3.0' } }));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
    writeFileSync(join(root, 'dist/index.html'), 'built');
    git('init');
    git('add', '-A');
    git('commit', '-m', 'fixture');
    const { fingerprint, error } = verifyLocalBuild(root, root, join(root, 'dist'), git('rev-parse', 'HEAD'));
    expect(fingerprint).toBeNull();
    expect(error).toMatch(/^offline dependency install failed: [\s\S]*ERR_PNPM_OUTDATED_LOCKFILE/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 180_000);
