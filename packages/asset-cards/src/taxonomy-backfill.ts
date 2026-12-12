import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, linkSync, mkdirSync, openSync, statSync, unlinkSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildIndex, cardFileGroups } from './build.js';
import { catalogAssetVisible } from './catalog-state.js';
import { catalogTaxonomy } from './catalog-taxonomy.js';
import { atlasTaxonomy, taxonomyPackSets } from './catalog-taxonomy-data.js';
import { loadCatalog } from './catalog-load.js';
import {
  ATLAS_COLLECTION_ID,
  ATLAS_PACK,
  ATLAS_VERSION,
  atlasDatabasePath,
  isAtlasSpriteId,
  searchAtlasPage,
} from './atlas.js';
import { captureStamps, changedPacks } from './index-stamps.js';
import { taxonomyTreeBuilder } from './taxonomy.js';
import { libraryFileFingerprint } from './taxonomy-snapshot.js';
import type { CardIndex } from './types.js';

async function cardFingerprint(root: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const group of cardFileGroups(root)) {
    for (let at = 0; at < group.length; at += 64) {
      const paths = group.slice(at, at + 64);
      const details = await Promise.all(paths.map((path) => stat(path)));
      paths.forEach((path, index) => {
        const info = details[index]!;
        hash.update(`${path}\0${info.ino}\0${info.size}\0${info.mtimeMs}\0${info.ctimeMs}\n`);
      });
    }
  }
  return hash.digest('hex');
}

const [rootArg, outputArg] = process.argv.slice(2);
if (!rootArg || !outputArg || process.argv.length !== 4) {
  throw new Error('Usage: node taxonomy-backfill.js <assets-root> <new-output.sqlite>');
}
const root = resolve(rootArg);
const output = resolve(outputArg);
if (existsSync(output)) throw new Error('Output already exists');
mkdirSync(dirname(output), { recursive: true });
const temporary = `${output}.${randomUUID()}.tmp`;
closeSync(openSync(temporary, 'wx', 0o600));

try {
  // A fresh, read-only build includes recent cards without rewriting the shared card index.
  const stamps = await captureStamps(root);
  const catalogBefore = statSync(`${root}/catalog.json`);
  const cardsBefore = await cardFingerprint(root);
  const filesBefore = await libraryFileFingerprint(root);
  let cards: CardIndex | undefined = await buildIndex(root);
  const catalogue = await loadCatalog(root, cards);
  const cardErrors = cards.errors.length;
  cards = undefined;
  const packSets = taxonomyPackSets();
  const builder = taxonomyTreeBuilder();
  const db = new DatabaseSync(temporary);
  try {
    db.exec('CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
    db.exec('CREATE TABLE assignments (id TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
    db.exec('BEGIN');
    const insert = db.prepare('INSERT INTO assignments (id, value) VALUES (?, ?)');
    const atlas = catalogue.atlas;
    const collection = atlas?.cards.collections[ATLAS_COLLECTION_ID];
    const pack = catalogue.packs.find((entry) => entry.id === ATLAS_PACK);
    for (const asset of catalogue.assets) {
      if (asset.cardType === 'collection' || !catalogAssetVisible(asset)) continue;
      if (atlas && collection && pack && isAtlasSpriteId(asset.id)) continue;
      const assignment = catalogTaxonomy(asset, packSets);
      builder.add(assignment);
      insert.run(assignment.id, JSON.stringify(assignment));
    }
    if (atlas && collection && pack) {
      const path = atlasDatabasePath(root);
      if (!existsSync(path)) throw new Error('Atlas database is unavailable');
      const { total } = searchAtlasPage(root, atlas.cards, {}, -1, 1, true, true);
      if (total) {
        const base = atlasTaxonomy(collection, packSets);
        builder.add(base, total);
        const atlasDb = new DatabaseSync(path, { readOnly: true });
        try {
          let written = 0;
          for (const row of atlasDb.prepare('SELECT row_id FROM sprites').iterate()) {
            const id = `t1:${ATLAS_PACK}/sprites/${row.row_id}@${ATLAS_VERSION}`;
            insert.run(id, JSON.stringify({ ...base, id }));
            written++;
          }
          if (written !== total) throw new Error('Atlas count changed during backfill');
        } finally {
          atlasDb.close();
        }
      }
    }
    const tree = builder.result();
    const report = { built: new Date().toISOString(), cardErrors, ...tree };
    const catalogAfter = statSync(`${root}/catalog.json`);
    if (
      catalogBefore.ino !== catalogAfter.ino ||
      catalogBefore.size !== catalogAfter.size ||
      catalogBefore.mtimeMs !== catalogAfter.mtimeMs ||
      catalogBefore.ctimeMs !== catalogAfter.ctimeMs ||
      cardsBefore !== (await cardFingerprint(root)) ||
      filesBefore !== (await libraryFileFingerprint(root)) ||
      (await changedPacks(root, stamps)).length
    )
      throw new Error('Library changed during backfill; retry with a fresh output path');
    db.prepare('INSERT INTO metadata (key, value) VALUES (?, ?)').run('coverage', JSON.stringify(report));
    db.exec('COMMIT');
    db.close();
    // Link is create-only: another backfill cannot be overwritten between the check and publication.
    linkSync(temporary, output);
    unlinkSync(temporary);
    console.log(
      JSON.stringify({
        output,
        total: report.total,
        coverage: report.coverage,
        eligible: report.eligible,
        cardErrors: report.cardErrors,
      }),
    );
    if (report.cardErrors) process.exitCode = 1;
  } catch (error) {
    try {
      db.close();
    } catch {
      /* close a failed transaction */
    }
    throw error;
  }
} catch (error) {
  try {
    unlinkSync(temporary);
  } catch {
    /* no temporary output remains */
  }
  throw error;
}
