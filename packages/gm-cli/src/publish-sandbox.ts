import { writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * Create network-off check profiles which hide host credentials and other daemon workspaces.
 * `gamebuilder` (builds and tests) may write only the pnpm store's `projects` registry, where pnpm links each project.
 * `gameinstall` (the dependency install alone) may write the whole store: adding a local `file:` tarball, as every game
 * vendors core, writes `index/`, `files/` and a `file+<path>` folder named after the tarball (#1570).
 * `npminstall` permits writes only to the separate npm cache, not the pnpm store. `gametest` (the game's own tests)
 * is `gamebuilder` with the sandbox's socket filter lifted, because a test may serve
 * a fake route on 127.0.0.1 (Blobs' voice renderer). It stays offline because publish runs it in a fresh network
 * namespace that holds only loopback (`unshare -rn`), so no host or outside address is reachable.
 */
export function writePublishSandbox(
  profileDir: string,
  home: string,
  workRoot: string,
  checkout: string,
  assetRoots: string[] = [],
  stagedRoots: string[] = [],
  pnpmStore?: string,
): void {
  const denied = [
    '.config/gh',
    '.config/ogm',
    '.config/netlify',
    '.ssh',
    '.aws',
    '.npmrc',
    '.git-credentials',
    '.codex',
    '.claude',
    '.claude-2',
    '.aiur/.env',
    '.aiur/accounts',
    '.aiur/github-budget',
    '.aiur/w',
    '.aiur/workspaces',
    '.aiur/repo',
    '.local/share/ogm/daemons',
    '.cache/ogm/assets',
  ].map((part) => join(home, part));
  denied.push(...assetRoots);
  // A nested deny requires bubblewrap to create a mount point inside the
  // already-denied parent. The parent alone also hides this profile.
  const profileFromWorkRoot = relative(workRoot, profileDir);
  if (profileFromWorkRoot === '..' || profileFromWorkRoot.startsWith(`..${sep}`) || isAbsolute(profileFromWorkRoot))
    denied.push(profileDir);
  denied.push(workRoot);
  const rules = [...new Set(denied)].map((path) => `${JSON.stringify(path)} = "deny"`).join('\n');
  const profile = (name: string, storeWrite: string | undefined, network = false) => [
    `[permissions.${name}]`,
    'extends = ":workspace"',
    `[permissions.${name}.filesystem]`,
    '":slash_tmp" = "deny"',
    rules,
    `${JSON.stringify(checkout)} = "write"`,
    ...(storeWrite ? [`${JSON.stringify(storeWrite)} = "write"`] : []),
    // The staged copies sit under the denied work root, and codex mounts only "write" carve-outs there: a "read"
    // carve-out left them missing, so every game build failed to find its blobs (#1548).
    ...stagedRoots.map((path) => `${JSON.stringify(path)} = "write"`),
    ...(network ? [`[permissions.${name}.network]`, 'enabled = true'] : []),
  ];
  writeFileSync(
    join(profileDir, 'config.toml'),
    [
      'default_permissions = "gamebuilder"',
      '[shell_environment_policy]',
      'inherit = "all"',
      ...profile('gamebuilder', pnpmStore ? join(pnpmStore, 'projects') : undefined),
      ...profile('gameinstall', pnpmStore),
      ...profile('npminstall', pnpmStore ? join(pnpmStore, 'npm-cache') : undefined),
      ...profile('gametest', pnpmStore ? join(pnpmStore, 'projects') : undefined, true),
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
}

/** The game process gets only operational values, never the host's credential environment. */
export function publishSandboxEnv(env: Record<string, string | undefined>, profileDir: string): Record<string, string> {
  const allowed = [
    'PATH',
    'HOME',
    'XDG_RUNTIME_DIR',
    'COREPACK_HOME',
    'PNPM_HOME',
    'npm_config_store_dir',
    'npm_config_cache',
    'npm_config_logs_max',
    'TMPDIR',
    'CI',
    'NODE_ENV',
    'OGM_BUILD_OUTPUT_DIR',
    'OGM_ASSETS_ROOT',
    'OGM_BLOB_ROOT',
    'GM_ASSET_CACHE_DIR',
    'GM_VERIFY_SOFTWARE_GL',
    // gm publish runs timed-out tests again on one worker under host load (og#1641).
    'VITEST_MAX_WORKERS',
    // These harmless paths are used by the publish command's isolated test fixture.
    'PNPM_LOG',
    'BUILD_ARGS_LOG',
    'BUILD_ENV_LOG',
    'ASSET_CACHE_SENTINEL',
  ];
  const result: Record<string, string> = { CODEX_HOME: profileDir, GIT_TERMINAL_PROMPT: '0' };
  for (const name of allowed) if (env[name] !== undefined) result[name] = env[name]!;
  return result;
}
