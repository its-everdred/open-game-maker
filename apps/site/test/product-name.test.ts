import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('keeps the retired product name out of active text', () => {
  const root = resolve(import.meta.dirname, '../../..');
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean);
  const historical = /^(?:prototypes\/|docs\/(?:handoff|research|plans\/ogm-v1-build)\/|docs\/spec\/.*-v0\.)/;
  const prototypeTests = new Set(['apps/web/e2e/prototype.spec.ts', 'apps/web/e2e/smoke.spec.ts']);
  const retiredName = new RegExp(`Game Maker ${'2000'}`, 'i');
  const matches = files.filter((file) => {
    if (historical.test(file) || prototypeTests.has(file) || !lstatSync(resolve(root, file)).isFile()) return false;
    const content = readFileSync(resolve(root, file));
    return !content.includes(0) && retiredName.test(content.toString('utf8'));
  });
  expect(matches).toEqual([]);
}, 30000);
