// Dedicated local harness for probe-style-authorize.ts; start once per measurement.
import { serve } from '@hono/node-server';
import { createApp } from '../src/app/app.js';
import { catalogRoutes } from '../src/catalog/routes.js';
import artifactRoutes from '../src/artifacts/routes.js';
import { makeDeps } from '../test/helpers.js';

const [assetsRoot, portArg] = process.argv.slice(2);
const port = Number(portArg);
if (!assetsRoot || !Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('Expected assets root and port');
const app = createApp(makeDeps());
let claimed = false;
let built = false;
app.post('/__style-probe/claim', (c) => {
  if (claimed) return c.text('Already claimed', 409);
  claimed = true;
  return c.text('Claimed');
});
app.use('/api/catalog/style-families', async (c, next) => {
  if (!claimed || built) return c.text('Probe already used or not claimed', 409);
  built = true;
  await next();
});
app.route('/api/catalog', catalogRoutes({ assetsRoot }));
app.route('/api/v1/artifacts', artifactRoutes);
serve({ fetch: app.fetch, hostname: '127.0.0.1', port });
