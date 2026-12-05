import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { gm, tempDir } from './helpers.js';

const parityCheck = vi.hoisted(() => vi.fn(async () => false));
vi.mock('../src/look/parity-check.js', async (original) => ({
  ...(await original<typeof import('../src/look/parity-check.js')>()),
  parityCheck,
}));

function game(decisions?: object): string {
  const root = tempDir('gm-parity-scope-');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      stdio: 'ignore',
    });
  git('init');
  writeFileSync(join(root, 'gm.manifest.json'), '{}');
  if (decisions) {
    mkdirSync(join(root, 'review'));
    writeFileSync(join(root, 'review/decisions.json'), JSON.stringify(decisions));
  }
  git('add', '-A');
  git('commit', '-m', 'fixture');
  return root;
}

async function parityResults(root: string) {
  const run = await gm(['look', 'check', '--all', '--json'], { cwd: root });
  return (JSON.parse(run.out.join('\n')).stills as { path: string }[]).filter((item) => item.path.includes('/parity'));
}

/* Kevin 2026-12-05: "make sure these new gates don't slow down or block unrelated tickets, only prototypes that have mocks already". */
it(
  'never runs the parity gate for a UI ticket with no approved mock or design source',
  { timeout: 60_000 },
  async () => {
    for (const root of [game(), game({ screens: { menu: { target: 'menu.png' } } })]) {
      parityCheck.mockClear();
      expect(await parityResults(root)).toEqual([]);
      expect(parityCheck).not.toHaveBeenCalled();
      expect(existsSync(join(root, 'look/parity'))).toBe(false);
    }
  },
);

it('gates a screen whose decisions entry has a design source', { timeout: 60_000 }, async () => {
  parityCheck.mockClear();
  const root = game({ screens: { board: { target: 'target.png', source: 'design.html' } } });
  expect(await parityResults(root)).toMatchObject([{ status: 'fail' }]);
  expect(parityCheck).toHaveBeenCalledOnce();
});
