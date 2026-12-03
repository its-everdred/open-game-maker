// Start probe-style-server.ts with the real assets root and a free port, then run:
// pnpm --filter @ogm/api exec tsx scripts/probe-style-authorize.ts <port>
// Run on the API host; the harness permits exactly one cold style request.
import { loadavg } from 'node:os';
import { performance } from 'node:perf_hooks';

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Expected probe server port');
const origin = `http://127.0.0.1:${port}`;
const claim = await fetch(new URL('/__style-probe/claim', origin), { method: 'POST' });
if (!claim.ok) throw new Error('Probe server is unavailable or already used');
const gameId = 'g_probe';
const buildId = 'b_probe';
// Establish the connection before timing; the rebuild itself remains cold.
const authorize = () =>
  fetch(new URL('/api/v1/artifacts/authorize', origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ gameId, buildId }),
  });
const warmup = await authorize();
const warmupBody = (await warmup.json()) as { allowed?: boolean };
if (!warmupBody.allowed) throw new Error('Probe game was not authorized');
if (!warmup.ok) throw new Error(`authorize returned ${warmup.status}`);
const samples: number[] = [];
const initialLoad = loadavg()[0]!;
const started = performance.now();
let done = false;
const rebuild = fetch(new URL('/api/catalog/style-families', origin))
  .then(async (response) => {
    if (!response.ok) throw new Error(`style-families returned ${response.status}`);
    if (response.headers.get('cache-control')?.includes('max-age=0'))
      throw new Error('Stale response: restart the API and run against a cold cache');
    await response.arrayBuffer();
  })
  .finally(() => {
    done = true;
  });
let next = performance.now();
while (!done) {
  const wait = next - performance.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (done) break;
  const at = performance.now();
  const response = await authorize();
  const body = (await response.json()) as { allowed?: boolean };
  if (!response.ok || !body.allowed) throw new Error(`authorize failed: ${response.status}`);
  samples.push(performance.now() - at);
  next += 1000;
}
await rebuild;
if (samples.length < 2) throw new Error('Too few samples: confirm the style cache was cold and retry');
samples.sort((a, b) => a - b);
const p99 = samples[Math.ceil(samples.length * 0.99) - 1]!;
console.log(
  JSON.stringify({
    initialLoad,
    finalLoad: loadavg()[0],
    durationMs: performance.now() - started,
    samples: samples.length,
    p99Ms: p99,
    maxMs: samples.at(-1),
  }),
);
if (p99 >= 200 || initialLoad < 25 || loadavg()[0]! < 25) process.exitCode = 1;
