import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { publishSandboxEnv, writePublishSandbox } from '../src/publish-sandbox.js';
import { tempDir } from './helpers.js';

it('constructs a network-off profile input without host credentials in the game environment', () => {
  const root = tempDir('publish-sandbox-');
  const profile = join(root, 'profile');
  mkdirSync(profile);
  writePublishSandbox(profile, '/sandbox/user', '/sandbox/user/publish', '/sandbox/user/publish/this-game');
  const config = readFileSync(join(profile, 'config.toml'), 'utf8');
  expect(config).toContain('"/sandbox/user/.config/ogm" = "deny"');
  expect(config).toContain('"/sandbox/user/.cache/ogm/assets" = "deny"');
  expect(config).toContain(`${JSON.stringify(profile)} = "deny"`);
  expect(config).toContain('"/sandbox/user/publish" = "deny"');
  expect(config).toContain('"/sandbox/user/publish/this-game" = "write"');
  expect(config).toContain('":slash_tmp" = "deny"');
  expect(config).not.toContain('pnpm');
  const env = publishSandboxEnv({ PATH: '/bin', GITHUB_TOKEN: 'private', OGM_INTERNAL_TOKEN: 'private' }, profile);
  expect(env).toEqual({ PATH: '/bin', CODEX_HOME: profile, GIT_TERMINAL_PROMPT: '0' });
});

it('runs an install in the real publish sandbox when sandboxing is available', ({ skip }) => {
  const root = tempDir('publish-install-integration-');
  const workRoot = join(root, 'publish');
  const profile = join(workRoot, 'job', 'sandbox-profile');
  const checkout = join(workRoot, 'job', 'game');
  const assets = join(workRoot, 'job', 'assets');
  mkdirSync(profile, { recursive: true });
  mkdirSync(checkout, { recursive: true });
  mkdirSync(assets, { recursive: true });
  writeFileSync(join(assets, 'blob'), 'staged');
  const pnpm = join(checkout, 'pnpm');
  // #1548: the build must see its staged assets under the denied work root; a "read" carve-out hid them.
  writeFileSync(
    pnpm,
    `#!/bin/sh\n[ "$1" = install ] || exit 1\n[ ! -r "$CODEX_HOME/config.toml" ] || exit 2\n[ "$(cat ${JSON.stringify(join(assets, 'blob'))})" = staged ] || exit 3\ntouch installed\n`,
  );
  chmodSync(pnpm, 0o755);
  writePublishSandbox(profile, root, workRoot, checkout, [], [assets]);
  // Probe with the profile itself: a sandbox that cannot start here (no codex, no namespaces) skips the test.
  const probe = spawnSync('codex', ['sandbox', '-P', 'gamebuilder', '-C', checkout, '--', 'true'], {
    env: publishSandboxEnv({ ...process.env, HOME: root }, profile),
    encoding: 'utf8',
    timeout: 30_000,
  });
  if (probe.status !== 0) skip();
  const result = spawnSync(
    'codex',
    ['sandbox', '-P', 'gamebuilder', '--sandbox-state-disable-network', '-C', checkout, '--', pnpm, 'install'],
    { env: publishSandboxEnv({ ...process.env, HOME: root }, profile), encoding: 'utf8', timeout: 30_000 },
  );
  expect(result.status, result.stderr).toBe(0);
  expect(existsSync(join(checkout, 'installed'))).toBe(true);
});

it('hides the install profile through its denied publish parent without a nested mount', () => {
  const root = tempDir('publish-install-sandbox-');
  const workRoot = join(root, 'publish');
  const profile = join(workRoot, 'job', 'sandbox-profile');
  const checkout = join(workRoot, 'job', 'game');
  const assets = join(workRoot, 'job', 'assets');
  mkdirSync(profile, { recursive: true });
  writePublishSandbox(profile, root, workRoot, checkout, [], [assets]);
  const config = readFileSync(join(profile, 'config.toml'), 'utf8');
  expect(config).toContain(`${JSON.stringify(workRoot)} = "deny"`);
  expect(config).not.toContain(`${JSON.stringify(profile)} = "deny"`);
  expect(config).toContain(`${JSON.stringify(checkout)} = "write"`);
  expect(config).toContain(`${JSON.stringify(assets)} = "write"`);
});

// #1548: pnpm 10 links every install into <store>/projects; a read-only store failed every publish with EROFS.
it('lets a sandboxed install register its project in the pnpm store and nothing else in the store', ({ skip }) => {
  const root = tempDir('publish-store-integration-');
  const workRoot = join(root, 'publish');
  const profile = join(workRoot, 'job', 'sandbox-profile');
  const checkout = join(workRoot, 'job', 'game');
  const store = join(root, '.local', 'share', 'pnpm', 'store', 'v10');
  const projects = join(store, 'projects');
  mkdirSync(profile, { recursive: true });
  mkdirSync(checkout, { recursive: true });
  mkdirSync(projects, { recursive: true });
  writePublishSandbox(profile, root, workRoot, checkout, [], [], projects);
  const run = (script: string) =>
    spawnSync(
      'codex',
      ['sandbox', '-P', 'gamebuilder', '--sandbox-state-disable-network', '-C', checkout, '--', 'sh', '-c', script],
      { env: publishSandboxEnv({ ...process.env, HOME: root }, profile), encoding: 'utf8', timeout: 30_000 },
    );
  // Probe with the profile itself: a sandbox that cannot start here (no codex, no namespaces) skips the test.
  if (run('true').status !== 0) skip();

  expect(run(`ln -s "${checkout}" "${join(projects, 'abc123')}"`).status).toBe(0);
  expect(existsSync(join(projects, 'abc123'))).toBe(true);
  expect(run(`touch "${join(store, 'index-entry')}"`).status).not.toBe(0);
  expect(existsSync(join(store, 'index-entry'))).toBe(false);
});
