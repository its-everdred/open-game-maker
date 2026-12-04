import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

export type Stamp = [string, number | null, number | null, number | null, number | null];
export type Directories = { dirs: Stamp[]; tops: Array<[string, string[]]> };

function names(root: string, path: string): string[] {
  try {
    return readdirSync(join(root, path)).sort();
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return [];
    throw error;
  }
}

function stamp(root: string, path: string): Stamp {
  try {
    const info = statSync(join(root, path));
    return [path, info.mtimeMs, info.ctimeMs, info.dev, info.ino];
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? ''))
      return [path, null, null, null, null];
    throw error;
  }
}

/** Capture directory identities so later additions, removals and renames invalidate the file list. */
export function directoryStamps(root: string, built: number): Directories {
  const result: Stamp[] = [];
  const visit = (path: string, isRoot: boolean) => {
    const s = stamp(root, path);
    result.push(s);
    if (s[1] === null) return;
    if (s[1] > built || s[2]! > built) throw new Error(`card directory ${path} changed while building index`);
    const entries = readdirSync(join(root, path), { withFileTypes: true });
    if (isRoot && entries.some((entry) => entry.name === '.indexignore')) return;
    // Recursive card discovery follows symbolic links. Fall back to the full reader for those libraries,
    // where directory timestamps alone cannot track a link target changing outside the tree.
    if (entries.some((entry) => entry.isSymbolicLink())) throw new Error('symbolic link in card tree');
    for (const entry of entries) {
      if (entry.isDirectory()) visit(join(path, entry.name), false);
    }
  };
  const tops: Directories['tops'] = [];
  for (const top of ['packs', 'inspiration', 'sets']) {
    const ids = names(root, top);
    tops.push([top, ids]);
    for (const id of ids) {
      result.push(stamp(root, join(top, id, 'collection.card.json')));
      visit(join(top, id, 'cards'), true);
    }
  }
  return { dirs: result, tops };
}

const checkFiles = `
const { parentPort, workerData } = require('node:worker_threads');
const { statSync } = require('node:fs');
const { join } = require('node:path');
try {
  for (const file of workerData.files) {
    if (statSync(join(workerData.root, file)).mtimeMs > workerData.built) throw new Error('changed');
  }
  parentPort.postMessage(true);
} catch { parentPort.postMessage(false); }
`;

export async function idIndexFresh(
  root: string,
  inputs: string[],
  state: Directories,
  built: number,
): Promise<boolean> {
  if (!state || !Array.isArray(state.dirs) || !Array.isArray(state.tops) || !Array.isArray(inputs)) return false;
  const directoriesUnchanged = () => {
    for (const [top, expected] of state.tops) {
      const current = names(root, top);
      if (current.length !== expected.length || current.some((name, at) => name !== expected[at])) return false;
    }
    for (const expected of state.dirs) {
      const actual = stamp(root, expected[0]);
      if (actual.slice(1).some((value, at) => value !== expected[at + 1])) return false;
    }
    return true;
  };
  if (!directoriesUnchanged()) return false;
  if (inputs.length < 4000) {
    return (
      inputs.every((path) => {
        const s = stamp(root, path);
        return s[1] !== null && s[1] <= built;
      }) && directoriesUnchanged()
    );
  }
  const count = Math.min(8, inputs.length);
  const batches = Array.from({ length: count }, () => [] as string[]);
  inputs.forEach((path, i) => batches[i % count]!.push(path));
  const answers = await Promise.all(
    batches.map(
      (files) =>
        new Promise<boolean>((resolve) => {
          const worker = new Worker(checkFiles, {
            eval: true,
            execArgv: process.execArgv.filter((arg) => !arg.startsWith('--input-type')),
            workerData: { root, files, built },
          });
          worker.once('message', (value: boolean) => resolve(value));
          worker.once('error', () => resolve(false));
          worker.once('exit', () => resolve(false));
        }),
    ),
  );
  return answers.every(Boolean) && directoriesUnchanged();
}
