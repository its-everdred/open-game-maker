import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';

import { command } from '../src/commands/work/pr-check.js';
import type { GmContext } from '../src/command.js';
import { tempDir } from './helpers.js';

function fixture(withLibrary = true) {
  const root = tempDir('gm-ui-pr-check-');
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, '-c', 'user.name=test', '-c', 'user.email=test@example.test', ...args]);
  const file = (path: string, text: string) => {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  };
  git('init', '-q');
  file('README.md', 'base');
  if (withLibrary) {
    file(
      'games/cellar/design/ui-library.json',
      JSON.stringify({
        gallery: 'design/ui/gallery.html',
        sources: ['src/ui/kit.css'],
        components: ['gc-chip (HUD chip)'],
      }),
    );
    file('games/cellar/design/ui/gallery.html', '<div class="gc-chip"></div>');
    file('games/cellar/src/ui/kit.css', '.gc-chip { color: #abcdef; }');
  }
  git('add', '-A');
  git('commit', '-qm', 'base');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  file(
    'bin/gh',
    `#!/bin/sh\ncase "$2$3" in\n  *issues/10/comments*) exit 0 ;;\n  *issues/10) cat "$FAKE_ISSUE" ;;\n  *pulls?*) exit 0 ;;\n  *) exit 1 ;;\nesac\n`,
  );
  chmodSync(join(root, 'bin/gh'), 0o755);
  file('issue.json', JSON.stringify({ number: 10, labels: [{ name: 'role:ui' }], body: '' }));
  const errors: string[] = [];
  const ctx = {
    cwd: root,
    env: { PATH: `${join(root, 'bin')}:${process.env.PATH}`, FAKE_ISSUE: join(root, 'issue.json') },
    json: false,
    err: (line: string) => errors.push(line),
    out() {},
  } as GmContext;
  const body =
    'Refs #10\n\n## Related work\nReused: kit\nOverlap: none\nVerdict: build\n\n## UI review\nImpeccable: Checked contrast and hierarchy against the approved screen.\n';
  file('pr.md', body);
  return {
    root,
    file,
    git,
    errors,
    body,
    issue: (labels: string[], issueBody = '') =>
      file('issue.json', JSON.stringify({ number: 10, labels: labels.map((name) => ({ name })), body: issueBody })),
    commit: () => {
      git('add', 'games');
      git('commit', '-qm', 'ui change');
    },
    check: async () => {
      errors.length = 0;
      return command.run(ctx, [], { body: 'pr.md', base: 'origin/main', pr: 99 });
    },
  };
}

it('checks a UI change against the declared library and the critique notes', async () => {
  const f = fixture();
  f.file('games/cellar/src/ui/panel.ts', `export const view = '<div style="color: #123456">New panel</div>';\n`);
  f.commit();
  f.file('pr.md', f.body.replace(/\n## UI review[\s\S]*/, ''));
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('raw hex');
  expect(f.errors.join('\n')).toContain('library');
  expect(f.errors.join('\n')).toContain('Impeccable');
});

it('accepts use of an existing component without penalizing old library colours', async () => {
  const f = fixture();
  f.file('games/cellar/src/ui/panel.ts', `export const view = '<div class="gc-chip">Health</div>';\n`);
  f.commit();
  expect(await f.check()).toBe(0);
  f.file('pr.md', f.body.replace(/\n## UI review[\s\S]*/, ''));
  expect(await f.check()).toBe(1);
});

it('accepts a library source modification and checks design exports when one was approved', async () => {
  const f = fixture();
  f.file('games/cellar/src/ui/kit.css', '.gc-chip { color: #abcdef; }\n.gc-panel { color: #123456; }\n');
  f.file('games/cellar/design/screen/export.html', '<div class="gc-chip"></div>');
  f.issue(['role:ui', 'design:approved'], 'Design: games/cellar/design/screen/export.html');
  f.commit();
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('UI review needs Design:');
  f.file('pr.md', f.body + 'Design: games/cellar/design/screen/export.html\n');
  expect(await f.check()).toBe(0);
  f.issue(['role:ui', 'design:approved'], 'Design: games/cellar/design/missing/export.html');
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('design source');
});

it('does not gate unrelated tickets or games that have not declared a library', async () => {
  const f = fixture(false);
  f.file('games/cellar/src/ui/panel.ts', "export const color = '#123456';\n");
  f.commit();
  expect(await f.check()).toBe(0);
  expect(f.errors.join('\n')).toContain('no UI library');
  f.issue(['role:gameplay']);
  expect(await f.check()).toBe(0);
  expect(f.errors.join('\n')).not.toContain('no UI library');
});

it('recognizes imports, ignores selector IDs, and rejects newly added numeric hex colours', async () => {
  const f = fixture();
  f.file(
    'games/cellar/src/ui/panel.ts',
    "import './kit.css';\nconst root = document.querySelector('#abc');\nexport const tint = 0xaabbcc;\n",
  );
  f.commit();
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('raw hex colour');
  f.file('games/cellar/src/ui/panel.ts', "import './kit.css';\nconst root = document.querySelector('#abc');\n");
  f.commit();
  expect(await f.check()).toBe(0);
});

it('fails invalid or removed library declarations instead of silently skipping them', async () => {
  const f = fixture();
  f.file('games/cellar/design/ui-library.json', JSON.stringify({ gallery: '../other.html' }));
  f.file('games/cellar/src/ui/panel.ts', 'export const text = "panel";\n');
  f.commit();
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('invalid UI library');
  f.git('rm', 'games/cellar/design/ui-library.json');
  f.git('commit', '-qm', 'remove library');
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('declared UI library was removed');
});

it('does not treat a component mentioned in a comment as library use', async () => {
  const f = fixture();
  f.file('games/cellar/src/ui/panel.ts', '// Reuse class gc-chip later.\nexport const view = "panel";\n');
  f.commit();
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('touch or use its declared UI library');
});

it('fails closed when linked ticket labels cannot be read for changed game code', async () => {
  const f = fixture();
  f.file('games/cellar/src/ui/panel.ts', 'export const text = "panel";\n');
  f.commit();
  f.file('bin/gh', '#!/bin/sh\necho unavailable >&2\nexit 1\n');
  expect(await f.check()).toBe(1);
  expect(f.errors.join('\n')).toContain('Could not read linked ticket labels');
});
