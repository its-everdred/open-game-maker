import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ opendir: vi.fn() }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>();
  calls.opendir.mockImplementation(original.opendir);
  return { ...original, opendir: calls.opendir };
});

import { treeFingerprinter } from '../src/catalog/tree-fingerprint.js';

it('bounds cached directories while detecting changes in uncached trees', async () => {
  const root = mkdtempSync(join(tmpdir(), 'fingerprint-budget-'));
  try {
    for (const directory of ['a', 'b', 'c']) mkdirSync(join(root, 'tree', directory), { recursive: true });
    const fingerprint = treeFingerprinter(2);
    const initial = await fingerprint(root, 'tree');
    calls.opendir.mockClear();
    expect((await fingerprint(root, 'tree')).value).toBe(initial.value);
    expect(calls.opendir).toHaveBeenCalled();
    writeFileSync(join(root, 'tree', 'c', 'new.png'), 'image');
    expect((await fingerprint(root, 'tree')).value).not.toBe(initial.value);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
