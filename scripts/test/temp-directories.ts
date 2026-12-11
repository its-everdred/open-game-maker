import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const testDirs = new Set<string>();
const suiteDirs = new Set<string>();
let inTest = false;
let testRoot: string | undefined;

export function setTestTempRoot(root: string): void {
  testRoot = root;
}

/** Allocate a temporary directory owned by the current test or suite. */
export function testTempDir(prefix: string): string {
  const dir = mkdtempSync(join(testRoot ?? tmpdir(), prefix));
  (inTest ? testDirs : suiteDirs).add(dir);
  return dir;
}

export function beginTempTest(): void {
  inTest = true;
}

function removeDirs(dirs: Set<string>): void {
  const errors: unknown[] = [];
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
      dirs.delete(dir);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw new AggregateError(errors, 'Failed to clean temporary test directories');
}

export function endTempTest(): void {
  inTest = false;
  removeDirs(testDirs);
}

export function endTempSuite(): void {
  inTest = false;
  try {
    removeDirs(testDirs);
  } finally {
    removeDirs(suiteDirs);
  }
}
