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

it('uses virtual time through the Date.now property and after freezing Date', () => {
  const realm = { ogm: { __epoch: 1_000, __now: () => 50 } };
  runInNewContext(preludeSource, realm, { filename: 'prelude.js' });

  const result = runInNewContext(
    `(() => {
      const fromDescriptor = Object.getOwnPropertyDescriptor(Date, 'now').value();
      Object.freeze(Date);
      return [fromDescriptor, Date.now(), new Date().getTime()];
    })()`,
    realm,
  );

  expect(result).toEqual([1_050, 1_050, 1_050]);
});
