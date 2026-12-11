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
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    project.provide('publishTempRoot', root);
    // Vitest exits directly on interruption, without calling onClose.
    process.once('exit', cleanup);
    // Vitest closes its workers before onClose; timed-out work cannot recreate the root afterwards.
    project.vitest.onClose(() => {
      cleanup();
      process.off('exit', cleanup);
    });
  } catch (error) {
    process.off('exit', cleanup);
    cleanup();
    throw error;
  }
}
