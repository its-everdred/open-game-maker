import { loadEnv } from '@ogm/config';

import { catalogCache } from './cache.js';

const env = loadEnv('api', { OGM_ASSETS_ROOT: { kind: 'path', required: false } });
const cachedCatalog = catalogCache(env.OGM_ASSETS_ROOT);

// A cold projection can take longer than the gateway deadline. Return an unavailable
// response promptly while its shared load continues; the next request can retry.
export async function productionCatalog() {
  let cancelTimer: (() => void) | undefined;
  try {
    return await Promise.race([
      cachedCatalog(),
      new Promise<undefined>((resolve) => {
        const timer = setTimeout(resolve, 5_000);
        cancelTimer = () => clearTimeout(timer);
      }),
    ]);
  } finally {
    cancelTimer?.();
  }
}

// Build the shared projection while the API starts, before the first catalogue visitor needs it.
void cachedCatalog();
