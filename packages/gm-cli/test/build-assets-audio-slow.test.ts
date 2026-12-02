import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { LockEntry } from '@ogm/contracts';
import { expect, it, vi } from 'vitest';

import type { BuildJob } from '../src/commands/build/assets/types.js';

vi.mock('node:child_process', () => ({
  execFile: (
    _command: string,
    args: string[],
    options: { timeout?: number },
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ) => {
    // Model an encode that finishes after 121 seconds without delaying the test.
    if (options.timeout && options.timeout <= 121_000) {
      callback(new Error('killed by timeout'), '', 'encoding progress');
      return;
    }
    writeFileSync(args.at(-1)!, 'encoded audio');
    callback(null, '', '');
  },
}));

it('allows a music transcode that takes longer than 120 seconds', async () => {
  const { buildAudio } = await import('../src/commands/build/assets/audio.js');
  const source = join(mkdtempSync(join(tmpdir(), 'gm-slow-audio-')), 'theme.wav');
  writeFileSync(source, 'source audio');
  const job: BuildJob = {
    kind: 'audio',
    cacheKind: 'music',
    slug: 'theme',
    items: [
      {
        source,
        entry: {
          id: 't3:fixture/music/theme',
          license: 'CC0-1.0',
          rights: { uses: ['in-game'], audience: 'public', redistribution: 'free', attribution: null },
        } as unknown as LockEntry,
      },
    ],
    tiers: ['mobile'],
    recipe: {},
  };
  const result = await buildAudio(job);
  expect(Object.values(result.buffers)).toEqual([Buffer.from('encoded audio')]);
});
