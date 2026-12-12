import { spawnSync } from 'node:child_process';
import { linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const gate = fileURLToPath(new URL('../scripts/perf-gate.mjs', import.meta.url));
const budgets = readFileSync(new URL('../perf/budgets.json', import.meta.url), 'utf8');

it.each([
  ['symlink', symlinkSync],
  ['hard link', linkSync],
] as const)('rejects a report path that is a %s to the budget file', (_, link) => {
  const scratch = mkdtempSync(join(tmpdir(), 'ogmrt-perf-test-'));
  try {
    const budgetPath = join(scratch, 'budgets.json');
    const reportPath = join(scratch, 'report.json');
    writeFileSync(budgetPath, budgets);
    link(budgetPath, reportPath);

    const result = spawnSync(
      process.execPath,
      [gate, '--budgets', budgetPath, '--json', reportPath, '--bin', join(scratch, 'unused-ogmrt')],
      { encoding: 'utf8' },
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--json must differ from --budgets');
    expect(readFileSync(budgetPath, 'utf8')).toBe(budgets);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
