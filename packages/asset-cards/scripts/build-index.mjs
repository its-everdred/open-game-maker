#!/usr/bin/env node
import { stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { buildIndex, loadCatalog, writeCatalogSnapshot, writeIndex } from '../dist/index.js';

const root = resolve(process.argv.slice(2).find((argument) => argument !== '--') ?? fileURLToPath(new URL('../../../assets-local', import.meta.url)));
const packs = await stat(join(root, 'packs')).catch(() => null);
if (!packs?.isDirectory()) throw new Error(`asset root must contain an existing packs directory: ${join(root, 'packs')}`);
const started = Date.now();
const index = await buildIndex(root);
if (index.errors.length) {
  for (const error of index.errors) {
    process.stderr.write(`WARNING: skipped invalid card ${error.path}: ${error.errors.join('; ')}\n`);
  }
  process.stderr.write(`ERROR: ${index.errors.length} invalid card(s) skipped from the asset index\n`);
  // The library has no invalid cards (#2126): any skip is a regression, so the build fails after writing the valid ones.
  process.exitCode = 1;
}
const output = await writeIndex(root, index);
process.stdout.write(`${index.cards.length} cards, ${index.errors.length} errors -> ${output}\n`);
// Searches read this persisted snapshot instead of rebuilding the catalogue per call (#1771).
if (await stat(join(root, 'catalog.json')).catch(() => null)) {
  process.stdout.write(`catalogue search snapshot -> ${writeCatalogSnapshot(root, await loadCatalog(root, index), index, started)}\n`);
}
