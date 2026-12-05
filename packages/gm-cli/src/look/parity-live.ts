import type { Rect } from './score.js';

type Browser = Awaited<ReturnType<typeof import('@ogm/gm-verify').launchWebkit>>;

/** Capture the player-visible shell while reading part coordinates from its game frame. */
export async function captureLive(
  browser: Browser,
  url: string,
  width: number,
  height: number,
  scenario: string | undefined,
  storageState?: string,
  build?: string,
  head?: string,
): Promise<{ image: Buffer; parts: Record<string, Rect>; buildVerified: boolean }> {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    ...(storageState ? { storageState } : {}),
  });
  try {
    await context.addInitScript(() => {
      window.addEventListener('gm-frame-ready', () => {
        Reflect.set(window, '__parityFrameReady', true);
      });
      const descriptor = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
      if (descriptor?.get && descriptor.set) {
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
                    let value = event.data;
                    if (typeof value === 'string') {
                      try {
                        value = JSON.parse(value);
                      } catch {
                        value = null;
                      }
                    }
                    if (value?.t === 'load.frame') Reflect.set(window, '__parityFrameReady', true);
                    return (handler as (event: MessageEvent) => unknown).call(this, event);
                  }
                : handler,
            );
          },
        });
      }
    });
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!response?.ok()) throw new Error(`game navigation failed (${response?.status() ?? 'no response'})`);
    const deadline = Date.now() + 30_000;
    const findFrame = () =>
      page.frames().find((candidate) => {
        try {
          const target = new URL(candidate.url());
          return target.origin !== new URL(url).origin && /^\/(?:g|d)\/[^/]+\/[^/]+\//.test(target.pathname);
        } catch {
          return false;
        }
      });
    let frame = findFrame();
    while (!frame && Date.now() < deadline) {
      await page.waitForTimeout(100);
      frame = findFrame();
    }
    if (!frame) throw new Error('game frame did not appear');
    const segments = new URL(frame.url()).pathname.split('/');
    const gameId = decodeURIComponent(segments[2] ?? '');
    if (build && decodeURIComponent(segments[3] ?? '') !== build)
      throw new Error('the player page did not mount the requested build');
    let buildVerified = false;
    if (build && head && gameId) {
      try {
        const endpoint = new URL(`/api/v1/games/${encodeURIComponent(gameId)}/builds`, url);
        const answer = await context.request.get(endpoint.href, { timeout: 10_000 });
        if (answer.ok()) {
          const body = (await answer.json()) as { builds?: { id?: unknown; gitSha?: unknown; status?: unknown }[] };
          buildVerified =
            Array.isArray(body.builds) &&
            body.builds.some((item) => item.id === build && item.gitSha === head && item.status === 'tested');
        }
      } catch {
        /* A missing or inaccessible attestation cannot pass the gate. */
      }
    }
    await page.waitForFunction(() => Reflect.get(window, '__parityFrameReady') === true, null, { timeout: 30_000 });
    const result = await frame.evaluate(() => {
      const state = window as unknown as { __gmParts?: () => Record<string, Rect>; __gmScenario?: string | null };
      return {
        scenario: state.__gmScenario ?? null,
        parts: state.__gmParts?.() ?? {},
        width: innerWidth,
        height: innerHeight,
      };
    });
    if (scenario && result.scenario !== scenario) throw new Error(`scenario ${scenario} did not start`);
    const element = await frame.frameElement();
    const bounds = await element.boundingBox();
    if (!bounds || !result.width || !result.height) throw new Error('game frame has no visible bounds');
    const parts = Object.fromEntries(
      Object.entries(result.parts).map(([name, box]) => [
        name,
        {
          ...box,
          x: (box.x * bounds.width) / result.width + bounds.x,
          y: (box.y * bounds.height) / result.height + bounds.y,
          w: (box.w * bounds.width) / result.width,
          h: (box.h * bounds.height) / result.height,
        },
      ]),
    );
    return { image: await page.screenshot(), parts, buildVerified };
  } finally {
    await context.close();
  }
}
