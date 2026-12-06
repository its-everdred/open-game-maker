import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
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
    /* A relative store resolves inside the scratch copy, so only a pinned install reaches the source's store. */
    writeFileSync(join(root, '.gitignore'), 'dist/\nworker-store/\n');
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { build: 'node build.mjs' } }));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\nstoreDir: ./worker-store\n');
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
      error: 'dist differs from the isolated build: index.html',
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

/** A git fixture whose build writes `index.html` and `game.js` from tracked sources into --outDir; its prebuild fails. */
function fixture(prefix: string) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  mkdirSync(join(root, 'dist'));
  writeFileSync(join(root, '.gitignore'), 'dist/\n');
  /* Like Blobs' thumbnail step, the prebuild needs a blob store the scratch copy doesn't have. */
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ scripts: { prebuild: 'node -e "process.exit(1)"', build: 'node build.mjs' } }),
  );
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
  writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
  writeFileSync(join(root, 'game.src'), 'game v1');
  writeFileSync(
    join(root, 'build.mjs'),
    `import {copyFileSync, writeFileSync} from 'node:fs'; import {join} from 'node:path'; const out=process.argv[process.argv.indexOf('--outDir')+1]; if (process.env.PARITY_BUILD_CWD) writeFileSync(process.env.PARITY_BUILD_CWD, process.cwd()); writeFileSync(join(out,'index.html'),'built'); copyFileSync('game.src', join(out,'game.js'));`,
  );
  writeFileSync(join(root, 'dist/index.html'), 'built');
  writeFileSync(join(root, 'dist/game.js'), 'game v1');
  git('init');
  git('add', '-A');
  git('commit', '-m', 'fixture');
  return { root, dist: join(root, 'dist'), head: git('rev-parse', 'HEAD') };
}

it('passes a dist that also holds outputs from inputs outside git, as a Blobs prebuild writes', () => {
  /* Blobs' prebuild stages blob-store art and asset-library builds into public/ (gitignored), so the CI dist holds
     media/ and a/ files a scratch copy of HEAD can never build; every PR failed parity on them (#2122). */
  const { root, dist, head } = fixture('parity-extra-');
  try {
    mkdirSync(join(dist, 'media'));
    writeFileSync(join(dist, 'media', 'thumbnail.png'), 'blob art');
    mkdirSync(join(dist, 'a'));
    writeFileSync(join(dist, 'a', 'abc.mp3'), 'library audio');
    expect(verifyLocalBuild(root, root, dist, head)).toEqual({ fingerprint: buildFingerprint(dist) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 180_000);

it('fails a dist built from other source, naming the files that differ or are missing', () => {
  /* The gate exists to prove the captured build is HEAD's: a stale bundle or a dropped file must still fail, and the
     error (written to parity.json) must say which files, so a held PR can be diagnosed without rerunning. */
  const { root, dist, head } = fixture('parity-stale-');
  try {
    writeFileSync(join(dist, 'game.js'), 'game v0');
    expect(verifyLocalBuild(root, root, dist, head)).toEqual({
      fingerprint: null,
      error: 'dist differs from the isolated build: game.js',
    });
    rmSync(join(dist, 'index.html'));
    expect(verifyLocalBuild(root, root, dist, head).error).toBe(
      'dist differs from the isolated build: game.js, index.html',
    );
    /* A wholesale mismatch keeps the error (and parity.json) short: ten names, then a count. */
    writeFileSync(
      join(root, 'build.mjs'),
      `import {writeFileSync} from 'node:fs'; import {join} from 'node:path'; const out=process.argv[process.argv.indexOf('--outDir')+1]; for (let i = 10; i < 22; i++) writeFileSync(join(out, 'chunk-' + i + '.js'), 'new');`,
    );
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-qam', 'chunks'], {
      cwd: root,
    });
    const chunks = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    expect(verifyLocalBuild(root, root, dist, chunks).error).toBe(
      `dist differs from the isolated build: ${Array.from({ length: 10 }, (_, i) => `chunk-${i + 10}.js`).join(', ')} (+2 more)`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 180_000);

it('rebuilds under TMPDIR, so the host can keep the multi-GB scratch copy off RAM-backed /tmp', () => {
  const { root, dist, head } = fixture('parity-tmpdir-');
  const scratch = mkdtempSync(join(tmpdir(), 'parity-scratch-'));
  try {
    vi.stubEnv('TMPDIR', scratch);
    vi.stubEnv('PARITY_BUILD_CWD', join(root, 'build-cwd.txt'));
    expect(verifyLocalBuild(root, root, dist, head).fingerprint).not.toBeNull();
    expect(readFileSync(join(root, 'build-cwd.txt'), 'utf8').startsWith(join(scratch, 'gm-parity-build-'))).toBe(true);
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
}, 180_000);
