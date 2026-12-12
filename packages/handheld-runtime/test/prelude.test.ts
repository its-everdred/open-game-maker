import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

const preludeSource = readFileSync(new URL('../js/prelude.js', import.meta.url), 'utf8');

it('ignores the value returned by a queued microtask', async () => {
  const realm = { ogm: { __realTime: true } };
  runInNewContext(preludeSource, realm, { filename: 'prelude.js' });
  const calls = (await runInNewContext(
    `new Promise((resolve) => {
      const calls = [];
      queueMicrotask(() => {
        calls.push('callback');
        return { get then() { calls.push('then getter'); } };
      });
      queueMicrotask(() => resolve(calls));
    })`,
    realm,
  )) as string[];

  expect(calls).toEqual(['callback']);
});
