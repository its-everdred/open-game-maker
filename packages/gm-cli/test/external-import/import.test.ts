import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { artifactDigest } from '../../src/external-import/artifact.js';
import { buildImport, forkImport, readImportStatus } from '../../src/external-import/import.js';
import { parseRecipe } from '../../src/external-import/recipe.js';
import { tempDir } from '../helpers.js';

const digest = (content: string) => createHash('sha256').update(content).digest('hex');
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args], {
    encoding: 'utf8',
  }).trim();

function fixture() {
  const root = tempDir('ogm-import-');
  const upstream = join(root, 'upstream');
  const destination = join(root, 'imported');
  mkdirSync(upstream);
  git(upstream, 'init', '-q', '-b', 'main');
  writeFileSync(join(upstream, '.gitignore'), 'dist/\n');
  writeFileSync(join(upstream, 'LICENSE'), 'fixture license\n');
  writeFileSync(join(upstream, 'adapter.lock'), 'fixture adapter revision\n');
  writeFileSync(join(upstream, 'original.txt'), 'original layout\n');
  git(upstream, 'add', '.');
  git(upstream, 'commit', '-qm', 'Initial upstream');
  const first = git(upstream, 'rev-parse', 'HEAD');
  writeFileSync(join(upstream, 'original.txt'), 'updated original layout\n');
  git(upstream, 'commit', '-qam', 'Update upstream');
  const revision = git(upstream, 'rev-parse', 'HEAD');
  const bare = join(root, 'remote.git');
  execFileSync('git', ['clone', '--quiet', '--bare', upstream, bare]);

  const recipe = parseRecipe({
    version: 1,
    upstream: { repository: 'example/original', revision },
    engine: { name: 'fixture', version: '1.0.0', toolchain: 'node fixture' },
    adapter: {
      name: 'fixture-adapter',
      version: '1.0.0',
      revision: 'a'.repeat(40),
      evidence: { path: 'adapter.lock', sha256: digest('fixture adapter revision\n') },
    },
    licenses: [{ path: 'LICENSE', sha256: digest('fixture license\n'), description: 'fixture source license' }],
    capabilities: [{ name: 'pause', status: 'unknown', evidence: 'not tested' }],
    build: {
      install: [{ command: process.execPath, args: ['-e', 'process.exit(0)'] }],
      build: [
        {
          command: process.execPath,
          args: [
            '-e',
            "require('fs').mkdirSync('dist'); require('fs').writeFileSync('dist/result.txt', process.env.GH_TOKEN || 'built')",
          ],
        },
      ],
      artifact: 'dist',
    },
  });
  const createFork = vi.fn(async () => ({ fullName: 'maker/original', parent: 'example/original', fork: true }));
  const cloneFork = vi.fn(async (_repository: string, checkout: string) => {
    execFileSync('git', ['clone', '--quiet', '--no-checkout', bare, checkout]);
    git(checkout, 'remote', 'set-url', 'origin', 'https://github.com/maker/original.git');
  });
  return { root, destination, upstream, recipe, revision, first, createFork, cloneFork };
}

describe('external game import', () => {
  it('forks a pinned original history and records the independently built artifact', async () => {
    const f = fixture();
    await forkImport(f.recipe, 'maker', f.destination, { createFork: f.createFork, cloneFork: f.cloneFork });
    expect(f.createFork).toHaveBeenCalledWith('example/original', 'maker');
    expect(git(f.destination, 'rev-parse', 'HEAD')).toBe(f.revision);
    expect(git(f.destination, 'merge-base', '--is-ancestor', f.first, 'HEAD')).toBe('');
    expect(readFileSync(join(f.destination, 'original.txt'), 'utf8')).toBe('updated original layout\n');
    expect(readImportStatus(f.destination)).toMatchObject({
      status: 'forked',
      upstream: { repository: 'example/original', revision: f.revision },
      fork: { repository: 'maker/original', head: f.revision },
    });

    const built = await buildImport(f.destination, { PATH: '/usr/bin:/bin', GH_TOKEN: 'secret-fixture' });
    expect(readFileSync(join(f.destination, 'dist/result.txt'), 'utf8')).toBe('built');
    expect(built).toMatchObject({
      status: 'built',
      sourceRevision: f.revision,
      adapter: { revision: 'a'.repeat(40) },
      artifact: { path: 'dist', algorithm: 'sha256-tree-v1', sha256: expect.stringMatching(/^[a-f0-9]{64}$/) },
      capabilities: [{ name: 'pause', status: 'unknown' }],
    });
    expect(readImportStatus(f.destination)).toEqual(built);
  });

  it('refuses a mismatched fork parent before cloning', async () => {
    const f = fixture();
    f.createFork.mockResolvedValueOnce({ fullName: 'maker/original', parent: 'other/source', fork: true });
    await expect(forkImport(f.recipe, 'maker', f.destination, f)).rejects.toThrow('fork does not match');
    expect(f.cloneFork).not.toHaveBeenCalled();
  });

  it('refuses an existing checkout before requesting a fork', async () => {
    const f = fixture();
    mkdirSync(f.destination);
    await expect(forkImport(f.recipe, 'maker', f.destination, f)).rejects.toThrow('already exists');
    expect(f.createFork).not.toHaveBeenCalled();
  });

  it('refuses a pin outside the fork history', async () => {
    const f = fixture();
    const wrong = { ...f.recipe, upstream: { ...f.recipe.upstream, revision: 'f'.repeat(40) } };
    await expect(forkImport(wrong, 'maker', f.destination, f)).rejects.toThrow('upstream revision');
    expect(existsSync(join(f.destination, '.git', 'ogm-import.json'))).toBe(false);
  });

  it('records failures without claiming an artifact when pinned license evidence changes', async () => {
    const f = fixture();
    await forkImport(f.recipe, 'maker', f.destination, f);
    writeFileSync(join(f.destination, 'LICENSE'), 'changed\n');
    git(f.destination, 'add', 'LICENSE');
    git(f.destination, 'commit', '-qm', 'Change license evidence');
    await expect(buildImport(f.destination, { PATH: '/usr/bin:/bin' })).rejects.toThrow('license evidence');
    expect(readImportStatus(f.destination)).toMatchObject({ status: 'failed' });
    expect(existsSync(join(f.destination, 'dist'))).toBe(false);
  });

  it('refuses a dirty source and preserves the failed status without running the recipe', async () => {
    const f = fixture();
    await forkImport(f.recipe, 'maker', f.destination, f);
    writeFileSync(join(f.destination, 'original.txt'), 'uncommitted\n');
    await expect(buildImport(f.destination, { PATH: '/usr/bin:/bin' })).rejects.toThrow('uncommitted');
    expect(readImportStatus(f.destination)).toMatchObject({ status: 'failed' });
    expect(existsSync(join(f.destination, 'dist'))).toBe(false);
  });

  it('rejects unsafe paths before a fork can be requested', () => {
    const f = fixture();
    expect(() => parseRecipe({ ...f.recipe, build: { ...f.recipe.build, artifact: '../outside' } })).toThrow();
    expect(() => parseRecipe({ ...f.recipe, licenses: [{ ...f.recipe.licenses[0], path: '../LICENSE' }] })).toThrow();
  });
});

it('refuses a second build while the import is locked', async () => {
  const f = fixture();
  await forkImport(f.recipe, 'maker', f.destination, f);
  mkdirSync(join(f.destination, '.git', 'ogm-import.lock'));
  await expect(buildImport(f.destination, { PATH: '/usr/bin:/bin' })).rejects.toThrow('import is locked');
  expect(readImportStatus(f.destination).status).toBe('forked');
});

it('records a failed recipe step without treating its output as a built artifact', async () => {
  const f = fixture();
  const recipe = {
    ...f.recipe,
    build: { ...f.recipe.build, install: [{ command: process.execPath, args: ['-e', 'process.exit(7)'] }] },
  };
  await forkImport(recipe, 'maker', f.destination, f);
  await expect(buildImport(f.destination, { PATH: '/usr/bin:/bin' })).rejects.toThrow('recipe step failed');
  expect(readImportStatus(f.destination)).toMatchObject({
    status: 'failed',
    failure: expect.stringContaining('recipe step failed'),
  });
  expect(readImportStatus(f.destination).artifact).toBeUndefined();
});

it('rejects a changed checkout origin before running any build command', async () => {
  const f = fixture();
  await forkImport(f.recipe, 'maker', f.destination, f);
  git(f.destination, 'remote', 'set-url', 'origin', 'https://github.com/other/repository.git');
  await expect(buildImport(f.destination, { PATH: '/usr/bin:/bin' })).rejects.toThrow('origin no longer matches');
  expect(existsSync(join(f.destination, 'dist'))).toBe(false);
});

it('reports import status through the CLI', async () => {
  const { gm } = await import('../helpers.js');
  const f = fixture();
  await forkImport(f.recipe, 'maker', f.destination, f);
  const result = await gm(['games', 'import-status', '--checkout', f.destination, '--json']);
  expect(result.code).toBe(0);
  expect(JSON.parse(result.out.join('\n'))).toMatchObject({ status: 'forked', upstream: { revision: f.revision } });
  expect((await gm(['games', 'import', '--owner', 'maker'])).code).toBe(2);
});

it('creates a GitHub fork once and reuses it on a later import', async () => {
  const f = fixture();
  const bin = join(f.root, 'bin');
  const calls = join(f.root, 'gh-calls');
  const created = join(f.root, 'gh-created');
  mkdirSync(bin);
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh
printf '%s\\n' "$*" >> "$IMPORT_TEST_CALLS"
case "$*" in
  'api repos/maker/original')
    if [ -f "$IMPORT_TEST_CREATED" ]; then
      echo '{"full_name":"maker/original","parent":{"full_name":"example/original"},"fork":true}'
    else echo 'HTTP 404' >&2; exit 1; fi ;;
  'api user --jq .login') echo maker ;;
  'api -X POST repos/example/original/forks') touch "$IMPORT_TEST_CREATED" ;;
  'api repos/maker/original/commits/'*) echo '{}' ;;
  *) exit 1 ;;
esac
`,
  );
  chmodSync(join(bin, 'gh'), 0o755);
  const env = { PATH: `${bin}:/usr/bin:/bin`, IMPORT_TEST_CALLS: calls, IMPORT_TEST_CREATED: created };
  await forkImport(f.recipe, 'maker', f.destination, { env, cloneFork: f.cloneFork });
  await forkImport(f.recipe, 'maker', join(f.root, 'second-checkout'), { env, cloneFork: f.cloneFork });
  const requests = readFileSync(calls, 'utf8');
  expect(requests.match(/api -X POST repos\/example\/original\/forks/g)).toHaveLength(1);
  expect(requests).toContain(`api repos/maker/original/commits/${f.revision}`);
});

it('rejects artifact symlinks instead of hashing files outside the checkout', () => {
  const root = tempDir('ogm-import-artifact-');
  mkdirSync(join(root, 'dist'));
  writeFileSync(join(root, 'outside'), 'outside');
  symlinkSync(join(root, 'outside'), join(root, 'dist', 'outside'));
  expect(() => artifactDigest(root, 'dist')).toThrow('symlink');
});
