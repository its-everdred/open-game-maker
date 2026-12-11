import process from 'node:process';

import { refreshCatalogSnapshot } from './catalog-snapshot.js';

/** Detached entry for a search's background refresh: rebuild and save the catalogue snapshot, then exit (#2448). */
await refreshCatalogSnapshot(process.argv[2]!, Number(process.argv[3]));
