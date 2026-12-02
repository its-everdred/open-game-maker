#!/usr/bin/env node
/*
 * Frame-time probe: open a built game (or one scenario of it) in headless Chromium or WebKit, let it warm up, then
 * record every requestAnimationFrame interval for N seconds and report p50/p95/p99, hitches and the game's own
 * renderInfo. `gm perf` measures load and resource budgets; this measures the steady frame cadence and the hitches.
 *
 *   node frametime.mjs --dist dist --scenario boss --browser webkit --seconds 30
 *   node frametime.mjs --url http://127.0.0.1:5173/?scenario=boss --browser chromium --cpu 4 --json
 *
 * Exit 0 when p95 <= --budget and no hitch (> --hitch ms) lands after the warm-up; 1 when either fails; 2 on bad use;
 * 3 when the host's 1-minute load per core is above 1 at the end (the numbers are noise: report the check as unchecked).
 * Headless numbers are relative (software GL, no thermal limits): compare before/after on one host, never quote them
 * as iPhone numbers.
 */
import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { availableParallelism, loadavg } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.efk': 'application/octet-stream', '.bin': 'application/octet-stream',
};

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

/** Summarise frame intervals (ms). A hitch is one interval above `hitchMs`; `overBudget` is the share above budget. */
export function summarize(intervals, { budgetMs, hitchMs }) {
  const sorted = [...intervals].sort((a, b) => a - b);
  const round = (v) => Math.round(v * 10) / 10;
  const hitches = intervals.filter((v) => v > hitchMs);
  const p95 = percentile(sorted, 95);
  return {
    frames: intervals.length,
    fps: intervals.length ? round(1000 / (intervals.reduce((a, b) => a + b, 0) / intervals.length)) : 0,
    p50: round(percentile(sorted, 50)),
    p95: round(p95),
    p99: round(percentile(sorted, 99)),
    max: round(sorted.at(-1) ?? 0),
    overBudget: intervals.length ? round((100 * intervals.filter((v) => v > budgetMs).length) / intervals.length) : 0,
    hitches: hitches.length,
    worstHitches: [...hitches].sort((a, b) => b - a).slice(0, 5).map(round),
    pass: intervals.length > 0 && p95 <= budgetMs && hitches.length === 0,
  };
}

function parse(argv) {
  const o = { browser: 'chromium', seconds: 20, warmup: 5, budget: 1000 / 30, hitch: 50, cpu: 1, viewport: '390x844', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'json') { o.json = true; continue; }
    if (key === 'help') { o.help = true; continue; }
    const value = argv[++i];
    if (value === undefined) throw new Error(`--${key} needs a value`);
    o[key] = ['seconds', 'warmup', 'budget', 'hitch', 'cpu'].includes(key) ? Number(value) : value;
  }
  if (!o.help && !o.url && !o.dist) throw new Error('pass --dist <dir> or --url <loopback url>');
  if (!['chromium', 'webkit'].includes(o.browser)) throw new Error('--browser is chromium or webkit');
  if (o.cpu !== 1 && o.browser !== 'chromium') throw new Error('--cpu throttling needs --browser chromium');
  if (o.url && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(o.url)) throw new Error('--url is loopback only');
  if (!/^\d+x\d+$/.test(o.viewport)) throw new Error('--viewport is WxH, e.g. 390x844');
  return o;
}

function serve(dir) {
  const root = resolve(dir);
  if (!existsSync(join(root, 'index.html'))) throw new Error(`no index.html in ${root}: build the game first`);
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = resolve(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

/* Game repos reach Playwright only through gm's own dependency on @ogm/gm-verify (pnpm keeps it out of the root). */
async function playwright() {
  try {
    return await import('playwright');
  } catch {
    for (let dir = process.cwd(); ; dir = dirname(dir)) {
      const cli = join(dir, 'node_modules/@ogm/gm-cli');
      if (existsSync(cli)) {
        const verify = createRequire(join(realpathSync(cli), 'package.json')).resolve('@ogm/gm-verify');
        return createRequire(verify)('playwright');
      }
      if (dirname(dir) === dir) throw new Error('playwright not found: run from a game repo or the core repo');
    }
  }
}

/* Installed before the game's scripts: our own rAF loop runs on the same vsync as the game's, so its intervals are
 * the frames the player sees. Recording starts only when the probe is armed, after the warm-up. */
function probe() {
  const w = window;
  w.__ft = { armed: false, last: 0, intervals: [] };
  const tick = (now) => {
    const ft = w.__ft;
    if (ft.armed && ft.last) ft.intervals.push(now - ft.last);
    ft.last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.help) {
    console.log('usage: frametime.mjs (--dist dir [--scenario name] | --url loopback) [--browser chromium|webkit] [--cpu 4]\n'
      + '       [--seconds 20] [--warmup 5] [--budget 33.3] [--hitch 50] [--viewport 390x844] [--json]');
    return 0;
  }
  const server = o.dist ? await serve(o.dist) : undefined;
  let url = o.url ?? `http://127.0.0.1:${server.address().port}/`;
  if (o.scenario) url += `${url.includes('?') ? '&' : '?'}scenario=${encodeURIComponent(o.scenario)}`;
  const { chromium, webkit } = await playwright();
  const [width, height] = o.viewport.split('x').map(Number);
  const browser = await (o.browser === 'webkit' ? webkit : chromium).launch({ headless: true });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 3, hasTouch: true, isMobile: o.browser === 'chromium' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(probe);
    if (o.cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: o.cpu });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(o.warmup * 1000);
    await page.evaluate(() => { window.__ft.armed = true; });
    await page.waitForTimeout(o.seconds * 1000);
    const intervals = await page.evaluate(() => { window.__ft.armed = false; return window.__ft.intervals; });
    const renderInfo = await page.evaluate(() => window.__gm?.renderInfo?.() ?? null).catch(() => null);
    const stats = summarize(intervals, { budgetMs: o.budget, hitchMs: o.hitch });
    const loadPerCore = Math.round((loadavg()[0] / availableParallelism()) * 100) / 100;
    const busy = loadPerCore > 1;
    const report = { url, browser: o.browser, cpu: o.cpu, viewport: o.viewport, budgetMs: Math.round(o.budget * 10) / 10, hitchMs: o.hitch, ...stats, loadPerCore, verdict: busy ? 'unchecked' : stats.pass ? 'pass' : 'fail', renderInfo, consoleErrors: errors.slice(0, 10) };
    if (o.json) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(`${o.browser}${o.cpu > 1 ? ` cpu x${o.cpu}` : ''} ${o.viewport}: ${stats.frames} frames, ${stats.fps} fps`);
      console.log(`p50 ${stats.p50} ms  p95 ${stats.p95} ms (budget ${report.budgetMs})  p99 ${stats.p99} ms  max ${stats.max} ms`);
      console.log(`over budget ${stats.overBudget}%  hitches >${o.hitch} ms: ${stats.hitches}${stats.hitches ? ` (worst ${stats.worstHitches.join(', ')})` : ''}`);
      if (renderInfo) console.log(`renderInfo ${JSON.stringify(renderInfo)}`);
      if (errors.length) console.log(`console errors: ${errors.length} (first: ${errors[0]})`);
      console.log(busy ? `unchecked: host load ${loadPerCore} per core (above 1); rerun when the host is quiet` : stats.pass ? 'pass' : 'fail');
    }
    return busy ? 3 : stats.pass ? 0 : 1;
  } finally {
    await browser.close();
    server?.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error(error.message);
    process.exit(/needs a value|pass --|is chromium|needs --browser|loopback only|is WxH/.test(error.message) ? 2 : 1);
  });
}
