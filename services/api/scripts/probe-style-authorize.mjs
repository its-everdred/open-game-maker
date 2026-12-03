// Usage: node probe-style-authorize.mjs <api-origin> <game-id> <build-id>
// Run against an API with a cold style cache and its production-sized index.
import { loadavg } from 'node:os';
import { performance } from 'node:perf_hooks';

const [origin, gameId, buildId] = process.argv.slice(2);
if (!origin || !gameId || !buildId) throw new Error('Expected API origin, game ID and build ID');
// Establish the connection before timing; the rebuild itself remains cold.
const authorize = () => fetch(new URL('/api/v1/artifacts/authorize', origin), {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ gameId, buildId }),
});
const warmup = await authorize();
await warmup.arrayBuffer();
if (!warmup.ok) throw new Error(`authorize returned ${warmup.status}`);
const samples = [];
const started = performance.now();
let done = false;
const rebuild = fetch(new URL('/api/catalog/style-families', origin)).then(async (response) => {
  if (!response.ok) throw new Error(`style-families returned ${response.status}`);
  await response.arrayBuffer();
}).finally(() => { done = true; });
let next = performance.now();
while (!done) {
  const wait = next - performance.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (done) break;
  const at = performance.now();
  const response = await authorize();
  await response.arrayBuffer();
  if (!response.ok) throw new Error(`authorize returned ${response.status}`);
  samples.push(performance.now() - at);
  next += 1000;
}
await rebuild;
if (!samples.length) throw new Error('No authorization samples collected');
samples.sort((a, b) => a - b);
const p99 = samples[Math.ceil(samples.length * 0.99) - 1];
console.log(JSON.stringify({ loadAverage: loadavg()[0], durationMs: performance.now() - started, samples: samples.length, p99Ms: p99, maxMs: samples.at(-1) }));
if (p99 >= 200) process.exitCode = 1;
