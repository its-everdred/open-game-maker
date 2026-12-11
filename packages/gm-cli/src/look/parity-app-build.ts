import { execFileSync, spawn } from 'node:child_process';
import { lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CommandError, type GmContext } from '../command.js';
import { rejectSymlinkDirectories } from '../commands/capture/shell.js';
import { buildFingerprint } from './parity-build.js';
import { cleanHead } from './run-provenance.js';

export const APP_BUILD_RECEIPT = '.gm-app-parity.json';

/** A receipt binds the bytes captured later to a successful app build of this clean checkout. */
export function verifiedAppBuild(dist: string, head: string, fingerprint: string): boolean {
  try {
    const path = join(dist, APP_BUILD_RECEIPT);
    rejectSymlinkDirectories(dirname(path));
    if (!lstatSync(path).isFile()) return false;
    const receipt = JSON.parse(readFileSync(path, 'utf8')) as { version?: unknown; head?: unknown; distHash?: unknown };
    return receipt.version === 1 && receipt.head === head && receipt.distHash === fingerprint;
  } catch {
    return false;
  }
}

export async function buildAppForParity(ctx: GmContext, root: string): Promise<void> {
  const dist = join(root, 'apps/web/dist');
  const receipt = join(dist, APP_BUILD_RECEIPT);
  rejectSymlinkDirectories(dirname(receipt));
  rmSync(receipt, { force: true });
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  if (cleanHead(root) !== head) throw new CommandError('app parity build needs a clean source tree');
  const code = await new Promise<number>((resolve, reject) => {
    const child = spawn('pnpm', ['--filter', '@ogm/web', 'build'], { cwd: root, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (status) => resolve(status ?? 1));
  });
  if (code !== 0) throw new CommandError(`app build failed (${code})`);
  if (cleanHead(root) !== head) throw new CommandError('source changed during the app build');
  const distHash = buildFingerprint(dist, APP_BUILD_RECEIPT);
  const temporary = join(dirname(receipt), `parity-build-${process.pid}.tmp`);
  try {
    writeFileSync(temporary, JSON.stringify({ version: 1, head, distHash }) + '\n', { flag: 'wx' });
    renameSync(temporary, receipt);
  } finally {
    rmSync(temporary, { force: true });
  }
  ctx.out(`app parity build recorded for ${head}`);
}
