import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, inject } from 'vitest';

const dirs: string[] = [];

export function publishTempDir(prefix: string): string {
  const dir = mkdtempSync(join(inject('publishTempRoot'), prefix));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
