import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { it } from 'vitest';

import { publishTempDir } from './publish-temp.js';

it('interrupts its runner after creating a publish directory', async () => {
  publishTempDir('publish-interrupted-');
  writeFileSync(join(tmpdir(), 'probe-interrupt-ready'), 'ready');
  process.kill(process.ppid, 'SIGTERM');
  await new Promise(() => {});
}, 120_000);
