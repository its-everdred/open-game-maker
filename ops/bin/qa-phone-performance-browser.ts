import { createRequire } from 'node:module';
import { join } from 'node:path';
import { env } from 'node:process';
import { acquireSlot } from '../../packages/gm-verify/src/semaphore.ts';
import { configureIsolatedTargets } from './qa-phone-performance-targets.ts';
import { frameP95, type PartialPhonePerformanceMeasurements } from './qa-phone-performance-budget.ts';
import type { launch } from '../../packages/gm-verify/src/browser.js';

// Resolve the browser already installed by gm-verify; this script adds no dependency.
const require = createRequire(join(import.meta.dirname, '../../packages/gm-verify/package.json'));
type Browser = Awaited<ReturnType<typeof launch>>;
type Page = Awaited<ReturnType<Browser['newPage']>>;
const { chromium } = require('playwright') as { chromium: { launch(options: object): Promise<Browser> } };

/** Record the host's inbound bridge messages before the application creates its ports. */
export function installFrameTrace(): void {
  const host = window as unknown as { __qaFrameAt?: number };
  const descriptor = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage')!;
  Object.defineProperty(MessagePort.prototype, 'onmessage', {
    configurable: true,
    get() {
      return descriptor.get!.call(this);
    },
    set(handler: unknown) {
      descriptor.set!.call(
        this,
        typeof handler === 'function'
          ? function (this: MessagePort, event: MessageEvent) {
              let data = event.data;
              if (typeof data === 'string') {
                try {
                  data = JSON.parse(data);
                } catch {
                  /* not a bridge message */
                }
              }
              if (data?.t === 'load.frame' && host.__qaFrameAt === undefined) host.__qaFrameAt = performance.now();
              return (handler as (event: MessageEvent) => unknown).call(this, event);
            }
          : handler,
      );
    },
  });
}

async function configure(page: Page, app: string, gameId: string): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  // Chrome's regular 4G profile: 150 ms RTT, 1.6 Mbps down and 750 Kbps up.
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1_600_000 / 8,
    uploadThroughput: 750_000 / 8,
    connectionType: 'cellular4g',
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const patterns = [
    { urlPattern: `${app}/api/v1/games/${gameId}/saves*` },
    { urlPattern: `${app}/api/v1/saves/${gameId}*` },
  ];
  // Intercept only save endpoints through CDP; Playwright routing disables the HTTP cache.
  await cdp.send('Fetch.enable', {
    patterns,
  });
  cdp.on('Fetch.requestPaused', (event) => {
    const method = event.request.method;
    void (
      ['GET', 'HEAD'].includes(method)
        ? cdp.send('Fetch.continueRequest', { requestId: event.requestId })
        : cdp.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'BlockedByClient' })
    ).catch(() => {});
  });
  await configureIsolatedTargets(cdp, page, patterns);
}

async function frameIntervals(page: Page, game: boolean): Promise<number> {
  const frame = game
    ? await (await page.locator('.game-frame iframe').elementHandle())?.contentFrame()
    : page.mainFrame();
  if (!frame) throw new Error('game iframe missing');
  const intervals = await frame.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const values: number[] = [];
        let previous = 0;
        const tick = (time: number) => {
          if (previous) values.push(time - previous);
          previous = time;
          if (values.length === 30) resolve(values);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  return frameP95(intervals);
}

async function runSurface(
  browser: Browser,
  app: string,
  gameId: string,
  cookie: { name: string; value: string },
  game: boolean,
  record: (metric: 'coldMs' | 'warmMs' | 'frameP95Ms', value: number) => void,
) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2.75,
    isMobile: true,
    hasTouch: true,
    // Workers can issue writes outside page-target interception. Keep the QA run read-only.
    serviceWorkers: 'block',
    userAgent:
      'Mozilla/5.0 (Linux; Android 12; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  });
  try {
    await context.addCookies([{ ...cookie, url: app }]);
    await context.addInitScript(installFrameTrace);
    const page = await context.newPage();
    await configure(page, app, gameId);
    const times: number[] = [];
    for (let i = 0; i < 2; i++) {
      const start = performance.now();
      await page.goto(`${app}${game ? `/g/${encodeURIComponent(gameId)}` : '/all'}`, {
        waitUntil: 'domcontentloaded',
        timeout: 120_000,
      });
      if (game) {
        await page.waitForFunction(
          () => typeof (window as unknown as { __qaFrameAt?: number }).__qaFrameAt === 'number',
          null,
          { timeout: 120_000 },
        );
        await page.locator('.game-frame iframe').waitFor({ state: 'visible', timeout: 30_000 });
      } else {
        await page.locator(`[data-game-id="${gameId}"] button`).first().waitFor({ state: 'visible', timeout: 120_000 });
      }
      times.push(performance.now() - start);
      record(i === 0 ? 'coldMs' : 'warmMs', times[i]!);
    }
    if (game) {
      const frame = page.frameLocator('.game-frame iframe');
      for (const label of ['Play', 'Endless', 'Blobs', 'Play', 'Play']) {
        await frame.getByText(label, { exact: true }).filter({ visible: true }).first().tap({ timeout: 30_000 });
        await page.waitForTimeout(500);
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frameP95Ms = await Promise.race([
      frameIntervals(page, game),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('frame sampling timed out')), 30_000);
      }),
    ]).finally(() => clearTimeout(timer));
    record('frameP95Ms', frameP95Ms);
    return { coldMs: times[0]!, warmMs: times[1]!, frameP95Ms };
  } finally {
    await context.close();
  }
}

export async function measurePhonePerformance(
  app: string,
  gameId: string,
  cookie: { name: string; value: string },
  onProgress: (measurements: PartialPhonePerformanceMeasurements) => void = () => {},
): Promise<PartialPhonePerformanceMeasurements> {
  const slot = await acquireSlot({ runtimeDir: env.XDG_RUNTIME_DIR, waitMs: 90_000 });
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        ...(env.GM_VERIFY_SOFTWARE_GL === '1'
          ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
          : ['--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist']),
        '--disable-features=LocalNetworkAccessChecks',
        '--site-per-process',
      ],
    });
    const measurements: PartialPhonePerformanceMeasurements = { shell: {}, blobs: {} };
    const record = (surface: 'shell' | 'blobs') => (metric: 'coldMs' | 'warmMs' | 'frameP95Ms', value: number) => {
      measurements[surface]![metric] = value;
      onProgress(measurements);
    };
    const errors: string[] = [];
    for (const surface of ['shell', 'blobs'] as const) {
      try {
        await runSurface(browser, app, gameId, cookie, surface === 'blobs', record(surface));
      } catch {
        errors.push(`${surface} measurement incomplete`);
      }
    }
    if (errors.length) throw new Error(errors.join('; '));
    return measurements;
  } finally {
    try {
      await browser?.close();
    } finally {
      slot.release();
    }
  }
}
