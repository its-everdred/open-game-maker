import { loadEnv } from '@ogm/config';

import { catalogCache } from './cache.js';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });
export const productionCatalog = catalogCache(env.OGM_ASSETS_ROOT);
