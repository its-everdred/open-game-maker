import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Sqlite } from './open.js';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url));

const migrationFile = /^\d{14}_[a-z0-9_]+\.sql$/;

// Applies `<YYYYMMDDHHmmss>_<name>.sql` files in name order, each in its own transaction,
// recording `migration:<file>` in app_meta. Applied files are never re-run or edited.
export function migrate(input: { sqlite: Sqlite; dir?: string }): { applied: string[] } {
  const { sqlite } = input;
  const dir = input.dir ?? MIGRATIONS_DIR;
  sqlite.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');

  const isApplied = sqlite.prepare<[string], { key: string }>('SELECT key FROM app_meta WHERE key = ?');
  const record = sqlite.prepare<[string, string]>('INSERT INTO app_meta (key, value) VALUES (?, ?)');
  const applied: string[] = [];

  for (const file of readdirSync(dir)
    .filter((name) => migrationFile.test(name))
    .sort()) {
    const key = `migration:${file}`;
    if (isApplied.get(key)) continue;

    const sql = readFileSync(`${dir}/${file}`, 'utf8');
    // A table rebuild drops the old table, and with foreign keys on that DROP cascades into every child table (a
    // `PRAGMA foreign_keys` inside the transaction is ignored). So keys go off around the transaction and the result
    // is checked before it commits, the SQLite procedure for schema changes.
    // Rows that were already orphaned before the migration (old ledger rows of deleted jobs) don't fail it.
    const keys = sqlite.pragma('foreign_keys', { simple: true }) === 1;
    const orphansBefore = (sqlite.pragma('foreign_key_check') as unknown[]).length;
    if (keys) sqlite.pragma('foreign_keys = OFF');
    try {
      sqlite.transaction(() => {
        sqlite.exec(sql);
        const broken = sqlite.pragma('foreign_key_check') as unknown[];
        if (broken.length > orphansBefore)
          throw new Error(`foreign key check failed: ${JSON.stringify(broken.slice(0, 5))}`);
        record.run(key, new Date().toISOString());
      })();
    } catch (error) {
      throw new Error(`migration ${file} failed: ${(error as Error).message}`, { cause: error });
    } finally {
      if (keys) sqlite.pragma('foreign_keys = ON');
    }
    applied.push(file);
  }

  return { applied };
}
