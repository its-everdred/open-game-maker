import { realpathSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { countAtlasMatches } from './atlas-counts.js';
import type { AtlasRow } from './atlas.js';

export function queryAtlasPage(
  db: DatabaseSync,
  databasePath: string,
  match: string,
  after: number,
  limit: number,
  includeTotal: boolean,
  allowedRows?: number[],
): { rows: AtlasRow[]; total: number } {
  const rows = (
    allowedRows !== undefined
      ? match
        ? db
            .prepare(
              'WITH page AS (SELECT rowid, rank FROM sprites_fts WHERE sprites_fts MATCH ? AND rowid IN (SELECT value FROM json_each(?)) ORDER BY rank, rowid LIMIT ? OFFSET ?) SELECT s.row_id AS rowId, s.caption, s.subject FROM page JOIN sprites s ON s.row_id = page.rowid ORDER BY page.rank, page.rowid',
            )
            .all(match, JSON.stringify(allowedRows), limit, Math.max(0, after))
        : db
            .prepare(
              'SELECT row_id AS rowId, caption, subject FROM sprites WHERE row_id > ? AND row_id IN (SELECT value FROM json_each(?)) ORDER BY row_id LIMIT ?',
            )
            .all(after, JSON.stringify(allowedRows), limit)
      : match
        ? db
            .prepare(
              'WITH page AS (SELECT rowid, rank FROM sprites_fts WHERE sprites_fts MATCH ? ORDER BY rank, rowid LIMIT ? OFFSET ?) SELECT s.row_id AS rowId, s.caption, s.subject FROM page JOIN sprites s ON s.row_id = page.rowid ORDER BY page.rank, page.rowid',
            )
            .all(match, limit, Math.max(0, after))
        : db
            .prepare('SELECT row_id AS rowId, caption, subject FROM sprites WHERE row_id > ? ORDER BY row_id LIMIT ?')
            .all(after, limit)
  ) as AtlasRow[];
  const total = includeTotal
    ? allowedRows === undefined
      ? countAtlasMatches(db, realpathSync(databasePath), match)
      : Number(
          (
            (match
              ? db
                  .prepare(
                    'SELECT count(*) AS count FROM sprites_fts WHERE sprites_fts MATCH ? AND rowid IN (SELECT value FROM json_each(?))',
                  )
                  .get(match, JSON.stringify(allowedRows))
              : db
                  .prepare('SELECT count(*) AS count FROM sprites WHERE row_id IN (SELECT value FROM json_each(?))')
                  .get(JSON.stringify(allowedRows))) as { count: number }
          ).count,
        )
    : 0;
  return { rows, total };
}
