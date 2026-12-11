import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    testTempRoot: string;
    testTempControlRoot: string;
  }
}

export const TEMP_PREFIXES = ['publish-', 'gm-cli-', 'gm-lib-', 'ogm-api-blobs-', 'ogm-api-games-', 'ogm-api-private-'];

export default function setup(project: TestProject): void {
  const controlRoot = tmpdir();
  // Keep paths short enough for Unix-domain socket fixtures under the session root.
  const root = mkdtempSync(join(controlRoot, 't-'));
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    project.provide('testTempRoot', root);
    project.provide('testTempControlRoot', controlRoot);
    process.once('exit', cleanup);
    // Workers are stopped before onClose; check before removing the private session.
    project.vitest.onClose(() => {
      try {
        const leaks = readdirSync(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && TEMP_PREFIXES.some((prefix) => entry.name.startsWith(prefix)))
          .map((entry) => entry.name)
          .sort();
        if (leaks.length) throw new Error(`Temporary test directories left behind: ${leaks.join(', ')}`);
      } finally {
        cleanup();
        process.off('exit', cleanup);
      }
    });
  } catch (error) {
    process.off('exit', cleanup);
    cleanup();
    throw error;
  }
}
