// @vitest-environment node

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

it('checks a new baseline against existing styles at the CI event base', () => {
  const root = mkdtempSync(join(tmpdir(), 'ui-gate-base-'));
  try {
    for (const dir of [
      'apps/web/tools',
      'apps/web/src',
      'apps/site/src',
      'apps/site/factory',
      'apps/site/public',
      'packages/host/src',
    ]) {
      mkdirSync(join(root, dir), { recursive: true });
    }
    for (const script of ['ui-gate.mjs', 'ui-audit.mjs']) {
      copyFileSync(new URL(`../tools/${script}`, import.meta.url), join(root, 'apps/web/tools', script));
    }
    const file = 'apps/web/src/screen.tsx';
    const baseline = join(root, 'apps/web/tools/ui-gate-baseline.json');
    const existing = '<button>Existing</button>\n';
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();

    git('init', '--quiet');
    git('config', 'user.name', 'UI Gate Test');
    git('config', 'user.email', 'ui-gate@example.invalid');
    writeFileSync(join(root, file), existing);
    git('add', file);
    git('commit', '--quiet', '-m', 'Existing UI');
    const base = git('rev-parse', 'HEAD');

    writeFileSync(join(root, file), `${existing}<button>New</button>\n`);
    writeFileSync(baseline, JSON.stringify({ [file]: { 'raw-button': 2 } }));
    git('add', file, baseline);
    git('commit', '--quiet', '-m', 'Gate rollout');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');

    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify({ pull_request: { base: { sha: base } } }));
    const runGate = () =>
      spawnSync(process.execPath, [join(root, 'apps/web/tools/ui-gate.mjs')], {
        encoding: 'utf8',
        // eslint-disable-next-line no-restricted-properties -- preserve the test subprocess environment.
        env: { ...process.env, CI: 'true', GITHUB_EVENT_NAME: 'pull_request', GITHUB_EVENT_PATH: eventPath },
      });

    const raised = runGate();
    expect(raised.status).toBe(1);
    expect(raised.stderr).toContain(`raises raw-button in ${file} to 2 (base allowance 1)`);

    writeFileSync(join(root, file), existing);
    writeFileSync(baseline, JSON.stringify({ [file]: { 'raw-button': 1 } }));
    const unchanged = runGate();
    expect(unchanged.status, unchanged.stderr).toBe(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
