import { execFileSync, type ExecFileSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { cleanHead } from './run-provenance.js';

function files(root: string, path = ''): [string, string][] {
  return readdirSync(join(root, path), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const name = join(path, entry.name);
      if (entry.isDirectory()) return files(root, name);
      if (!entry.isFile()) throw new Error('build contains a non-file entry');
      return [
        [
          name,
          createHash('sha256')
            .update(readFileSync(join(root, name)))
            .digest('hex'),
        ] as [string, string],
      ];
    });
}

function rejectEscapingLinks(root: string, directory = root): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      const target = realpathSync(path);
      if (target !== root && !target.startsWith(root + sep)) throw new Error('source symlink escapes the copy');
    }
    if (entry.isDirectory()) rejectEscapingLinks(root, path);
  }
}

/** pnpm prints its errors on stdout, so keep the tail of both streams, after a spawn or timeout code. */
function commandOutput(error: unknown): string {
  const { code, stdout, stderr } = error as { code?: unknown; stdout?: Buffer | string; stderr?: Buffer | string };
  const text = [typeof code === 'string' ? code : '', stderr, stdout]
    .map((stream) => stream?.toString().trim() ?? '')
    .filter(Boolean)
    .join('\n');
  return text.length > 4096 ? text.slice(-4096) : text;
}

const captured: ExecFileSyncOptions = { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 };

export function buildFingerprint(dist: string): string {
  const entries = files(dist);
  if (!entries.length) throw new Error('empty build');
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}

/** Rebuild at HEAD into scratch and require the supplied dist to contain exactly those bytes. */
export function verifyLocalBuild(
  root: string,
  game: string,
  dist: string,
  head: string,
): { fingerprint: string | null; error?: string } {
  const scratch = mkdtempSync(join(tmpdir(), 'gm-parity-build-'));
  let step = 'source archive';
  try {
    if (cleanHead(root) !== head) return { fingerprint: null, error: 'source is not clean at HEAD' };
    const gamePath = relative(root, game);
    if (isAbsolute(gamePath) || gamePath === '..' || gamePath.startsWith(`..${sep}`))
      return { fingerprint: null, error: 'game is outside the source root' };
    const archive = join(scratch, 'source.tar'),
      source = join(scratch, 'source'),
      output = join(scratch, 'output');
    mkdirSync(source);
    mkdirSync(output);
    execFileSync('git', ['archive', '--format=tar', `--output=${archive}`, head], {
      cwd: root,
      stdio: 'ignore',
      timeout: 120_000,
    });
    execFileSync('tar', ['-xf', archive, '-C', source], { stdio: 'ignore', timeout: 120_000 });
    step = 'source symlink check';
    rejectEscapingLinks(realpathSync(source));
    step = 'pnpm store lookup';
    /* Off the source's filesystem pnpm silently uses a per-disk store (/tmp/.pnpm-store), so pin the source's own. */
    const store = execFileSync('pnpm', ['store', 'path'], {
      ...captured,
      cwd: root,
      encoding: 'utf8',
      timeout: 60_000,
    }).trim();
    step = 'offline dependency install';
    execFileSync('pnpm', ['install', '--frozen-lockfile', '--offline', '--ignore-scripts', '--store-dir', store], {
      ...captured,
      cwd: source,
      timeout: 600_000,
    });
    step = 'isolated game build';
    execFileSync('pnpm', ['run', 'build', '--outDir', output], {
      ...captured,
      cwd: join(source, gamePath),
      timeout: 600_000,
    });
    if (cleanHead(root) !== head) return { fingerprint: null, error: 'source changed during rebuild' };
    step = 'build fingerprint';
    const expected = buildFingerprint(output),
      actual = buildFingerprint(dist);
    return expected === actual
      ? { fingerprint: actual }
      : { fingerprint: null, error: 'dist differs from the isolated build' };
  } catch (error) {
    const detail = commandOutput(error);
    return { fingerprint: null, error: detail ? `${step} failed: ${detail}` : `${step} failed` };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
