import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    publishTempRoot: string;
  }
}

export default function setup(project: TestProject): void {
  const root = mkdtempSync(join(tmpdir(), 'publish-test-session-'));
  try {
    project.provide('publishTempRoot', root);
    // Vitest closes its workers before onClose; timed-out work cannot recreate the root afterwards.
    project.vitest.onClose(() => rmSync(root, { recursive: true, force: true }));
  } catch (error) {
    rmSync(root, { recursive: true, force: true });
    throw error;
  }
}
