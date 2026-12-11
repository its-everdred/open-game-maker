import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { gm, tempDir } from './helpers.js';

const inventory = (screens: object) => JSON.stringify({ screens });
const designed = {
  source: 'prototypes/approved.html',
  resources: ['prototypes/glass.css'],
  implementation: ['apps/web/src/routes/new/', 'apps/web/src/components/glass/Glass.tsx'],
  route: '/new',
  fixture: 'new-game',
};

function repo() {
  const root = tempDir('gm-app-parity-scope-');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  const commit = (files: Record<string, string>) => {
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), contents);
    }
    git('add', '-A');
    git('commit', '--allow-empty', '-m', 'fixture');
  };
  git('init', '-b', 'main');
  commit({
    'apps/web/design-parity/screens.json': inventory({ 'new-game': designed, pending: { route: '/later' } }),
    'prototypes/approved.html': '<div>approved</div>',
    'prototypes/glass.css': 'body {}',
    'apps/web/src/routes/new/screen.ts': 'a',
    'apps/web/src/components/glass/Glass.tsx': 'a',
    'apps/web/src/routes/unrelated/route.ts': 'a',
  });
  return { root, git, commit };
}

it('selects only designed app screens affected by source, resources, implementation or their own inventory entry', async () => {
  const { root, git, commit } = repo();
  for (const [files, expected] of [
    [{ 'apps/web/src/routes/new/screen.ts': 'b' }, ['app new-game']],
    [{ 'apps/web/src/components/glass/Glass.tsx': 'b' }, ['app new-game']],
    [{ 'prototypes/approved.html': 'changed' }, ['app new-game']],
    [{ 'prototypes/glass.css': 'body { color: red }' }, ['app new-game']],
    [{ 'apps/web/src/routes/unrelated/route.ts': 'b' }, []],
    [{ 'apps/web/design-parity/screens.json': inventory({ 'new-game': designed, pending: { route: '/other' } }) }, []],
    [
      { 'apps/web/design-parity/screens.json': inventory({ 'new-game': { ...designed, route: '/new?step=genre' } }) },
      ['app new-game'],
    ],
  ] as const) {
    const before = git('rev-parse', 'HEAD');
    commit(files);
    const result = await gm(['design', 'changed', before, '--app'], { cwd: root });
    expect(result.code, result.err.join('\n')).toBe(0);
    expect(result.out).toEqual(expected);
  }
});

it('preserves the existing game-only output unless --app is requested', async () => {
  const { root, git, commit } = repo();
  const before = git('rev-parse', 'HEAD');
  commit({ 'prototypes/approved.html': 'changed' });
  expect((await gm(['design', 'changed', before], { cwd: root })).out).toEqual([]);
  const result = await gm(['design', 'changed', before, '--app', '--json'], { cwd: root });
  expect(JSON.parse(result.out.join('\n'))).toEqual([{ app: true, screen: 'new-game' }]);
});

it('rejects app routes that could escape the local app origin', async () => {
  const { root, git, commit } = repo();
  const before = git('rev-parse', 'HEAD');
  commit({
    'apps/web/design-parity/screens.json': inventory({ 'new-game': { ...designed, route: '/\\outside.example/' } }),
  });
  const result = await gm(['design', 'changed', before, '--app'], { cwd: root });
  expect(result.code).not.toBe(0);
  expect(result.err.join('\n')).toContain('invalid app screen');
});
