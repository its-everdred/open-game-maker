import { loadEnv } from '@ogm/config';
import { catalogCache } from './cache.js';
import { audioRole, waveformCache } from './waveforms.js';

const { OGM_ASSETS_ROOT: root } = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: true } });
const catalog = await catalogCache(root)();
if (!catalog) throw new Error('Catalogue is unavailable');
const waveforms = waveformCache(root);
let processed = 0;
let flat = 0;
for (const asset of catalog.assets) {
  if (!audioRole(asset)) continue;
  const peaks = await waveforms.get(asset, catalog);
  processed++;
  if (!peaks?.length) flat++;
}
console.log(`Waveforms processed: ${processed}; flat fallbacks: ${flat}`);
