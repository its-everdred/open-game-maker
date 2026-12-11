import { loadCatalog } from '@ogm/asset-cards';
import { loadEnv } from '@ogm/config';
import { prewarmThumbnails } from './prewarm-thumbnails.js';
import { verifyPrivateTile } from './verify-private-tile.js';

// Run on the asset host before deploying. Atlas rows are virtual and are generated as they are viewed.
const root = process.argv[2];
if (!root) throw new Error('usage: node warm-thumbnails.js <assets-root> [shared-blocklist-file]');
const env = loadEnv('api', {
  OGM_COMMIT_INTERNAL_URL: { kind: 'url', required: false },
  OGM_COMMIT_SERVICE_TOKEN: { kind: 'secret', required: false },
});
const catalogue = await loadCatalog(root);
const verify =
  env.OGM_COMMIT_INTERNAL_URL && env.OGM_COMMIT_SERVICE_TOKEN
    ? (digest: string) => verifyPrivateTile(env.OGM_COMMIT_INTERNAL_URL!, env.OGM_COMMIT_SERVICE_TOKEN!, digest)
    : undefined;
const result = await prewarmThumbnails(root, catalogue, process.argv[3], verify);
process.stdout.write(
  `${result.processed} assets, ${result.distinct} distinct thumbnails, ${result.bytes} bytes, ${result.skipped} skipped, ${result.failed} failed, stopped=${result.stopped} (virtual atlas rows excluded); cache: ${result.cache.files} files, ${result.cache.logicalBytes} logical bytes, ${result.cache.allocatedBytes} allocated bytes; registry: ${result.registry.files} markers, ${result.registry.allocatedBytes} allocated bytes\n`,
);
if (result.failed) process.exitCode = 1;
