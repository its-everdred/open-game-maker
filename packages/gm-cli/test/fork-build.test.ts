import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { forkBuildRecipe } from '../src/fork-build.js';
import { tempDir } from './helpers.js';

it('requires an explicit supported recipe and lockfile at a standalone repository root', () => {
  const root = tempDir('fork-recipe-');
  const nested = join(root, 'games/demo');
  mkdirSync(nested, { recursive: true });
  expect(forkBuildRecipe(root, root)).toBeNull();
  writeFileSync(join(root, '.ogm-build.json'), '{"version":1,"packageManager":"npm"}');
  expect(() => forkBuildRecipe(root, root)).toThrow('package-lock.json');
  writeFileSync(join(root, 'package-lock.json'), '{}');
  expect(forkBuildRecipe(root, root)).toEqual({ packageManager: 'npm' });
  expect(forkBuildRecipe(root, nested)).toBeNull();
  writeFileSync(join(root, '.ogm-build.json'), '{"version":1,"packageManager":"npm","command":"sh"}');
  expect(() => forkBuildRecipe(root, root)).toThrow('unsupported');
});
