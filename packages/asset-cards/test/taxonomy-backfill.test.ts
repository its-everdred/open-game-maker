import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { FIXTURE } from './helpers.js';

it('backfills a fresh catalogue by asset id without rewriting its inputs or replacing an output', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'taxonomy-backfill-'));
  const root = join(scratch, 'library');
  const output = join(scratch, 'taxonomy.sqlite');
  const script = fileURLToPath(new URL('../dist/taxonomy-backfill.js', import.meta.url));
  try {
    cpSync(FIXTURE, root, { recursive: true });
    rmSync(join(root, 'packs/kenney-mini-dungeon/cards/broken-no-source.card.json'));
    rmSync(join(root, 'packs/kenney-mini-dungeon/cards/broken-status.card.json'));
    const catalogue = JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon', version: '2.0' }] });
    writeFileSync(join(root, 'catalog.json'), catalogue);
    execFileSync(process.execPath, [script, root, output], { timeout: 120_000 });
    expect(readFileSync(join(root, 'catalog.json'), 'utf8')).toBe(catalogue);
    const db = new DatabaseSync(output, { readOnly: true });
    try {
      const count = db.prepare('SELECT count(*) AS count FROM assignments').get() as { count: number };
      const row = db.prepare("SELECT value FROM metadata WHERE key = 'coverage'").get() as { value: string };
      const report = JSON.parse(row.value) as { total: number; cardErrors: number };
      expect(count.count).toBeGreaterThan(0);
      expect(report).toMatchObject({ total: count.count, cardErrors: 0 });
    } finally {
      db.close();
    }
    expect(() => execFileSync(process.execPath, [script, root, output], { stdio: 'ignore' })).toThrow();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}, 120_000);
