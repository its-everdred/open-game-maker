import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readIndexJson, writeIndexJson } from '../src/index-json.js';
import type { CardIndex } from '../src/types.js';

it('parses a multi-batch index off the event loop and preserves the data', async () => {
  const root = await mkdtemp(join(tmpdir(), 'index-json-'));
  try {
    const path = join(root, 'index.json');
    const index = { version: 4, cards: Array.from({ length: 300 }, (_, n) => ({ id: `card-${n}` })), inputs: ['a'] };
    await writeIndexJson(path, index as unknown as CardIndex);
    let done = false;
    const originalArgs = process.execArgv;
    process.execArgv = [...originalArgs, '--input-type=module'];
    try {
      const reading = readIndexJson(path).then((value) => {
        done = true;
        return value;
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(done).toBe(false);
      expect(await reading).toEqual(index);
    } finally {
      process.execArgv = originalArgs;
    }
    await writeFile(path, '{');
    await expect(readIndexJson(path)).rejects.toThrow('Could not parse card index');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);
