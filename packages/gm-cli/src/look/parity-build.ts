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

function fingerprintOf(entries: [string, string][]): string {
  if (!entries.length) throw new Error('empty build');
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}

export function buildFingerprint(dist: string): string {
  return fingerprintOf(files(dist));
}

const LISTED = 10;

/**
 * Every file the isolated build wrote must be in the dist with the same bytes. Files only in the dist pass: they come
 * from the game's pre/post build scripts, whose inputs git doesn't hold, so a scratch copy of HEAD can't produce them.
 */
function differingPaths(built: string, dist: [string, string][]): string[] {
  const expected = files(built);
  if (!expected.length) throw new Error('empty build');
  const actual = new Map(dist);
  return expected.filter(([name, digest]) => actual.get(name) !== digest).map(([name]) => name);
}

/** Rebuild at HEAD into scratch and require the supplied dist to hold every file it built, byte for byte. */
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
    /* Pre/post scripts stage inputs git doesn't hold (Blobs' prebuild copies blob-store art and builds the asset
       library into public/, 400s+ on a loaded host), so HEAD can't reproduce them; the comparison skips their outputs. */
    execFileSync('pnpm', ['--config.enable-pre-post-scripts=false', 'run', 'build', '--outDir', output], {
      ...captured,
      cwd: join(source, gamePath),
      timeout: 600_000,
    });
    if (cleanHead(root) !== head) return { fingerprint: null, error: 'source changed during rebuild' };
    step = 'build fingerprint';
    /* One read of the dist, so the returned fingerprint covers exactly the bytes that were compared. */
    const entries = files(dist),
      differing = differingPaths(output, entries),
      fingerprint = fingerprintOf(entries);
    if (!differing.length) return { fingerprint };
    const more = differing.length > LISTED ? ` (+${differing.length - LISTED} more)` : '';
    return {
      fingerprint: null,
      error: `dist differs from the isolated build: ${differing.slice(0, LISTED).join(', ')}${more}`,
    };
  } catch (error) {
    const detail = commandOutput(error);
    return { fingerprint: null, error: detail ? `${step} failed: ${detail}` : `${step} failed` };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
