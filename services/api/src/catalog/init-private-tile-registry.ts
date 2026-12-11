import { initializePrivateTileRegistry } from './private-tile-blocklist.js';

const file = process.argv[2];
if (!file) throw new Error('usage: node init-private-tile-registry.js <shared-blocklist-file>');
await initializePrivateTileRegistry(file);
process.stdout.write('Private thumbnail registry initialized.\n');
