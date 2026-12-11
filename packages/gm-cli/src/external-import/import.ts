import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';

import { CommandError, UsageError } from '../command.js';
import { artifactDigest } from './artifact.js';
import { parseRecipe, recipeSchema } from './recipe.js';

type Environment = Record<string, string | undefined>;
type Fork = { fullName: string; parent: string; fork: boolean };
type ForkOptions = {
  env?: Environment;
  createFork?: (repository: string, owner: string) => Promise<Fork>;
  cloneFork?: (repository: string, checkout: string) => Promise<void>;
};

const statusSchema = recipeSchema.extend({
  status: z.enum(['forked', 'building', 'built', 'failed']),
  fork: z.strictObject({
    repository: z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9_][A-Za-z0-9._-]*$/),
    head: z.string().regex(/^[a-f0-9]{40}$/),
    initialHead: z.string().regex(/^[a-f0-9]{40}$/),
  }),
  sourceRevision: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .optional(),
  artifact: z
    .strictObject({
      path: z.string(),
      algorithm: z.literal('sha256-tree-v1'),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .optional(),
  failure: z.string().optional(),
});
export type ImportStatus = z.infer<typeof statusSchema>;

// Build commands receive ordinary tool locations only. They do not inherit API or GitHub tokens.
function childEnvironment(env: Environment): Environment {
  const child: Environment = { GIT_TERMINAL_PROMPT: '0', CI: '1' };
  for (const name of ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'XDG_CACHE_HOME', 'PNPM_HOME', 'COREPACK_HOME']) {
    if (env[name] !== undefined) child[name] = env[name];
  }
  return child;
}

function git(checkout: string, args: string[], env: Environment): string {
  return execFileSync('git', ['-C', checkout, '-c', 'core.hooksPath=/dev/null', ...args], {
    env: childEnvironment(env),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 10 * 1024 * 1024,
  }).trim();
}

function originMatches(checkout: string, repository: string, env: Environment): boolean {
  const origin = git(checkout, ['remote', 'get-url', 'origin'], env)
    .replace(/\.git$/, '')
    .toLowerCase();
  return origin === `https://github.com/${repository}`.toLowerCase();
}

function statusPath(checkout: string): string {
  return join(checkout, '.git', 'ogm-import.json');
}

function writeStatus(checkout: string, status: ImportStatus): void {
  const target = statusPath(checkout);
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(status, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
    renameSync(temporary, target);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

export function readImportStatus(checkout: string): ImportStatus {
  try {
    return statusSchema.parse(JSON.parse(readFileSync(statusPath(checkout), 'utf8')));
  } catch {
    throw new CommandError('cannot read a valid import record in this checkout');
  }
}

async function githubFork(repository: string, owner: string, revision: string, env: Environment): Promise<Fork> {
  const run = (args: string[]) =>
    spawnSync('gh', args, {
      env: { ...env, GH_PROMPT_DISABLED: '1' },
      encoding: 'utf8',
      timeout: 30_000,
    });
  const endpoint = `repos/${owner}/${repository.split('/')[1]}`;
  let response = run(['api', endpoint]);
  if (response.status !== 0) {
    if (!(response.stderr ?? '').includes('HTTP 404'))
      throw new CommandError('cannot inspect the destination repository; check GitHub access and retry');
    const user = run(['api', 'user', '--jq', '.login']);
    if (user.status !== 0) throw new CommandError('cannot identify the authenticated GitHub account');
    const args = ['api', '-X', 'POST', `repos/${repository}/forks`];
    if (user.stdout.trim().toLowerCase() !== owner.toLowerCase()) args.push('-f', `organization=${owner}`);
    if (run(args).status !== 0) throw new CommandError('GitHub fork request failed; check GitHub access and retry');
    response = run(['api', endpoint]);
  }
  let value: { full_name?: unknown; parent?: { full_name?: unknown }; fork?: unknown };
  try {
    if (response.status !== 0) throw new Error('fork is not visible yet');
    value = JSON.parse(response.stdout) as typeof value;
  } catch {
    throw new CommandError('cannot verify the GitHub fork; retry after GitHub finishes creating it');
  }
  if (
    typeof value.full_name !== 'string' ||
    typeof value.parent?.full_name !== 'string' ||
    typeof value.fork !== 'boolean'
  )
    throw new CommandError('GitHub did not return fork provenance');
  const fork = { fullName: value.full_name, parent: value.parent.full_name, fork: value.fork };
  if (
    !fork.fork ||
    fork.fullName.toLowerCase() !== `${owner}/${repository.split('/')[1]}`.toLowerCase() ||
    fork.parent.toLowerCase() !== repository.toLowerCase()
  )
    throw new CommandError('fork does not match the requested upstream and owner');
  // Fork creation is asynchronous: wait briefly for the pinned commit before cloning. A later invocation can reuse it.
  for (const delay of [0, 1000, 2000, 4000, 8000]) {
    if (delay) await new Promise((done) => setTimeout(done, delay));
    const ready = run(['api', `${endpoint}/commits/${revision}`]);
    if (ready.status === 0) return fork;
    if (!/HTTP (404|409|422)/.test(ready.stderr ?? ''))
      throw new CommandError('cannot verify the pinned fork revision; check GitHub access and retry');
  }
  throw new CommandError(
    'the pinned fork revision is not available yet; retry after GitHub finishes creating the fork',
  );
}

export async function forkImport(
  recipeInput: unknown,
  owner: string,
  checkoutInput: string,
  options: ForkOptions = {},
): Promise<ImportStatus> {
  const recipe = parseRecipe(recipeInput);
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner))
    throw new UsageError('invalid fork owner', 'pass a GitHub user or organization name');
  const checkout = resolve(checkoutInput);
  if (existsSync(checkout)) throw new CommandError('checkout already exists');
  let parent: string;
  try {
    parent = realpathSync(dirname(checkout));
  } catch {
    throw new CommandError('checkout parent directory does not exist');
  }
  const env = options.env ?? {};
  try {
    git(parent, ['rev-parse', '--show-toplevel'], env);
    throw new CommandError('checkout must be outside an existing Git repository');
  } catch (error) {
    if (error instanceof CommandError) throw error;
  }
  const expected = `${owner}/${recipe.upstream.repository.split('/')[1]}`;
  const fork = await (
    options.createFork ?? ((repository, target) => githubFork(repository, target, recipe.upstream.revision, env))
  )(recipe.upstream.repository, owner);
  if (
    !fork.fork ||
    fork.fullName.toLowerCase() !== expected.toLowerCase() ||
    fork.parent.toLowerCase() !== recipe.upstream.repository.toLowerCase()
  )
    throw new CommandError('fork does not match the requested upstream and owner');
  const clone =
    options.cloneFork ??
    (async (repository: string, destination: string) => {
      const result = spawnSync(
        'git',
        [
          '-c',
          'core.hooksPath=/dev/null',
          'clone',
          '--no-checkout',
          `https://github.com/${repository}.git`,
          destination,
        ],
        {
          env: childEnvironment(env),
          stdio: 'ignore',
          timeout: 5 * 60_000,
        },
      );
      if (result.status !== 0)
        throw new CommandError('fork clone failed; check access and retry with a new checkout path');
    });
  await clone(fork.fullName, checkout);
  try {
    if (!originMatches(checkout, fork.fullName, env)) throw new Error('origin mismatch');
    const head = git(checkout, ['rev-parse', 'refs/remotes/origin/HEAD'], env);
    git(checkout, ['cat-file', '-e', `${recipe.upstream.revision}^{commit}`], env);
    const branches = git(checkout, ['branch', '-r', '--contains', recipe.upstream.revision], env);
    const tags = git(checkout, ['tag', '--contains', recipe.upstream.revision], env);
    if (!branches && !tags) throw new Error('revision is not on an advertised fork ref');
    git(checkout, ['checkout', '--detach', recipe.upstream.revision], env);
    const status: ImportStatus = {
      ...recipe,
      status: 'forked',
      fork: { repository: fork.fullName, head, initialHead: head },
    };
    writeStatus(checkout, status);
    return status;
  } catch {
    throw new CommandError(
      'fork checkout could not verify the upstream revision and origin; inspect the checkout before retrying',
    );
  }
}

function verifyEvidence(checkout: string, path: string, expected: string, env: Environment, label: string): void {
  try {
    const tree = git(checkout, ['ls-tree', 'HEAD', '--', path], env);
    if (!/^100(644|755) blob [a-f0-9]{40}\t/.test(tree) || tree.split('\t')[1] !== path)
      throw new Error('not a regular tracked file');
    const content = execFileSync('git', ['-C', checkout, '-c', 'core.hooksPath=/dev/null', 'show', `HEAD:${path}`], {
      env: childEnvironment(env),
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 10 * 1024 * 1024,
    });
    if (createHash('sha256').update(content).digest('hex') !== expected) throw new Error('digest mismatch');
  } catch {
    throw new CommandError(`${label} does not match its pinned tracked file: ${path}`);
  }
}

export async function buildImport(checkoutInput: string, env: Environment): Promise<ImportStatus> {
  const checkout = resolve(checkoutInput);
  readImportStatus(checkout);
  const lock = join(checkout, '.git', 'ogm-import.lock');
  try {
    mkdirSync(lock);
  } catch {
    throw new CommandError('import is locked; inspect any running build before removing the lock');
  }
  try {
    const previous = readImportStatus(checkout);
    const building: ImportStatus = { ...previous, status: 'building' };
    delete building.artifact;
    delete building.failure;
    delete building.sourceRevision;
    writeStatus(checkout, building);
    try {
      if (!originMatches(checkout, previous.fork.repository, env))
        throw new CommandError('checkout origin no longer matches the recorded fork');
      const sourceRevision = git(checkout, ['rev-parse', 'HEAD'], env);
      git(checkout, ['merge-base', '--is-ancestor', previous.upstream.revision, sourceRevision], env);
      if (git(checkout, ['status', '--porcelain', '--untracked-files=all'], env))
        throw new CommandError('checkout has uncommitted or untracked files');
      verifyEvidence(
        checkout,
        previous.adapter.evidence.path,
        previous.adapter.evidence.sha256,
        env,
        'adapter evidence',
      );
      for (const license of previous.licenses)
        verifyEvidence(checkout, license.path, license.sha256, env, 'license evidence');
      if (existsSync(join(checkout, previous.build.artifact)))
        throw new CommandError('artifact path already exists; remove the old output before building');
      for (const step of [...previous.build.install, ...previous.build.build]) {
        const result = spawnSync(step.command, step.args, {
          cwd: checkout,
          env: childEnvironment(env),
          stdio: 'ignore',
          timeout: 30 * 60_000,
        });
        if (result.status !== 0) throw new CommandError(`recipe step failed: ${step.command}`);
      }
      if (
        git(checkout, ['rev-parse', 'HEAD'], env) !== sourceRevision ||
        git(checkout, ['status', '--porcelain', '--untracked-files=all'], env)
      )
        throw new CommandError('recipe changed the source revision or left uncommitted files');
      const sha256 = artifactDigest(checkout, previous.build.artifact);
      const built: ImportStatus = {
        ...building,
        status: 'built',
        fork: { ...building.fork, head: sourceRevision },
        sourceRevision,
        artifact: { path: previous.build.artifact, algorithm: 'sha256-tree-v1', sha256 },
      };
      writeStatus(checkout, built);
      return built;
    } catch (error) {
      const failure = error instanceof CommandError ? error.message : 'build, source, or artifact verification failed';
      writeStatus(checkout, { ...building, status: 'failed', failure });
      throw new CommandError(failure);
    }
  } finally {
    rmdirSync(lock);
  }
}
