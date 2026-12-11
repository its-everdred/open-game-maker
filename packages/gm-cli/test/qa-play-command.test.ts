import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { command } from '../src/commands/qa/play-check.js';
import { tempDir } from './helpers.js';

const { acquireSlot, launch, pageExceededMemory } = vi.hoisted(() => ({
  acquireSlot: vi.fn(),
  launch: vi.fn(),
  pageExceededMemory: vi.fn(async () => false),
}));
vi.mock('@ogm/gm-verify', () => ({
  acquireSlot,
  hostControl: () => undefined,
  launchWebkit: launch,
  pageExceededMemory,
  watchReviewCrash: () => ({ crashed: () => false, dispose: () => {} }),
  sampleReviewMemory: async () => ({ heap: null, images: null }),
  REVIEW_PHONE_USER_AGENT: 'iPhone WebKit test agent',
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  pageExceededMemory.mockReset().mockResolvedValue(false);
});

describe('qa play-check published build', () => {
  it('retries a publish race and reports a capture-slot failure after fetching', async () => {
    const root = tempDir();
    try {
      const env = join(root, 'env');
      mkdirSync(env);
      writeFileSync(
        join(env, 'api.env'),
        'OGM_APP_ORIGIN=https://app.example.test\nOGM_GAMES_ORIGIN=https://games.example.test\nOGM_API_PORT=4300\nOGM_INTERNAL_TOKEN=internal\n',
      );
      writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=value\n');
      let manifestAttempts = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: string, options: RequestInit) => {
          const url = new URL(input);
          expect(url.origin).toBe('http://127.0.0.1:4300');
          expect(url.pathname).toContain('/internal/operator/games/game/builds/build/files/');
          expect((options.headers as Headers).get('x-ogm-internal')).toBe('internal');
          expect(input).not.toContain('/d/');
          if (url.pathname.endsWith('manifest.json') && manifestAttempts++ === 0)
            return new Response(null, { status: 404 });
          return new Response('{"playArea":{"tap":""}}', { status: 200 });
        }),
      );
      acquireSlot.mockRejectedValue(new Error('no free capture slot after 90000 ms'));
      const ctx = {
        cwd: root,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        env: { OGM_ENV_DIR: env },
      };
      /* A capture slot the host never gave is the host's problem, not the game's (#2150). */
      expect(await command.run(ctx, ['game', 'build'], { out: 'out', timeout: 170, stall: 0 })).toBe(75);
      const report = JSON.parse(readFileSync(join(root, 'out/play-check.json'), 'utf8'));
      expect(report.verdict).toBe('inconclusive-host');
      expect(report.checks[0]).toMatchObject({
        verdict: 'inconclusive-host',
        device: { profile: 'phone', width: 390, height: 844 },
        host: { reason: expect.stringContaining('capture slot') },
      });
      /* The 404 is retried once; the landscape fetch never happens (below). */
      expect(manifestAttempts).toBe(2);
      /* The other orientation would meet the same host: it is not played until the host can run it. */
      expect(report.viewports.map((entry: { viewport: string }) => entry.viewport)).toEqual(['phone']);
      expect(report.viewports[0].failures).toEqual([expect.stringContaining('capture slot: no free capture slot')]);
      expect(acquireSlot).toHaveBeenCalledWith(expect.objectContaining({ waitMs: 90_000 }));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 10_000);
  it('retains a missing session diagnosis in the combined report', async () => {
    const root = tempDir();
    try {
      const env = join(root, 'env');
      mkdirSync(env);
      writeFileSync(
        join(env, 'api.env'),
        'OGM_APP_ORIGIN=https://app.example.test\nOGM_GAMES_ORIGIN=https://games.example.test\nOGM_API_PORT=4300\nOGM_INTERNAL_TOKEN=internal\n',
      );
      const ctx = {
        cwd: root,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        env: { OGM_ENV_DIR: env },
      };
      expect(await command.run(ctx, ['game', 'build'], { out: 'out', timeout: 170, stall: 0 })).toBe(1);
      const report = JSON.parse(readFileSync(join(root, 'out/play-check.json'), 'utf8'));
      expect(report.failures).toEqual([
        expect.stringContaining('phone: qa play-check: missing the QA session'),
        expect.stringContaining('phone-landscape: qa play-check: missing the QA session'),
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it('preserves existing reports when arguments are invalid', async () => {
    const root = tempDir();
    try {
      mkdirSync(join(root, 'out', 'phone'), { recursive: true });
      writeFileSync(join(root, 'out', 'play-check.json'), 'aggregate');
      writeFileSync(join(root, 'out', 'phone', 'play-check.json'), 'portrait');
      const ctx = {
        cwd: root,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        env: { OGM_ENV_DIR: join(root, 'empty-env') },
      };
      await expect(command.run(ctx, ['invalid/id', 'build'], { out: 'out', timeout: 170, stall: 0 })).rejects.toThrow(
        'invalid game or build id',
      );
      expect(readFileSync(join(root, 'out', 'play-check.json'), 'utf8')).toBe('aggregate');
      expect(readFileSync(join(root, 'out', 'phone', 'play-check.json'), 'utf8')).toBe('portrait');
      expect(await command.run(ctx, ['game', 'build'], { out: 'out', timeout: 170, stall: 0 })).toBe(1);
      expect(JSON.parse(readFileSync(join(root, 'out', 'play-check.json'), 'utf8')).failures).toHaveLength(2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it('creates each phone viewport and reports a landscape capture failure', async () => {
    const root = tempDir();
    try {
      const env = join(root, 'env');
      mkdirSync(env);
      writeFileSync(
        join(env, 'api.env'),
        'OGM_APP_ORIGIN=https://app.example.test\nOGM_GAMES_ORIGIN=https://games.example.test\nOGM_API_PORT=4300\nOGM_INTERNAL_TOKEN=internal\n',
      );
      writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=value\n');
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('{"playArea":{"directToPlay":true}}', { status: 200 })),
      );
      acquireSlot.mockReset().mockResolvedValue({ release: vi.fn() });
      const newContext = vi
        .fn()
        .mockRejectedValueOnce(new Error('portrait stopped'))
        .mockRejectedValueOnce(new Error('landscape stopped'));
      launch.mockResolvedValue({ newContext, close: vi.fn() });
      const ctx = {
        cwd: root,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err() {},
        emit() {},
        blobRoot: null,
        env: { OGM_ENV_DIR: env },
      };
      expect(await command.run(ctx, ['game', 'build'], { out: 'out', timeout: 170, stall: 0 })).toBe(1);
      expect(newContext.mock.calls.map(([options]) => options.viewport)).toEqual([
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]);
      const report = JSON.parse(readFileSync(join(root, 'out/play-check.json'), 'utf8'));
      expect(report.failures).toEqual([
        expect.stringContaining('phone: the check stopped: check/host problem: portrait stopped'),
        expect.stringContaining('phone-landscape: the check stopped: check/host problem: landscape stopped'),
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it.each([
    { declared: true, failLandscape: false, requireReplay: false },
    { declared: false, failLandscape: false, requireReplay: false },
    { declared: true, failLandscape: true, requireReplay: false },
    { declared: true, failLandscape: false, requireReplay: true },
    { declared: true, failLandscape: false, requireReplay: true, starved: true },
    { declared: true, failLandscape: false, requireReplay: false, memoryExceeded: true },
    { declared: true, failLandscape: false, requireReplay: false, starved: true, pageError: true },
    { declared: true, failLandscape: false, requireReplay: true, closeStuck: true },
    { declared: true, failLandscape: false, requireReplay: false, pageError: true, closeStuck: true },
    { declared: true, failLandscape: false, requireReplay: false, firstPageError: true, closeStuck: true },
    // Blobs build_01M955SJ2BMKZP5HDDYWNV0S5W: the Play tap timed out, then the frame probe and the browser close failed.
    { declared: true, failLandscape: false, requireReplay: false, tapTimeout: true, closeStuck: true },
    // Open-Games #1493: software WebKit fired a frame every ~10 s on a backdrop-filter screen, so every tap timed out.
    { declared: true, failLandscape: false, requireReplay: false, tapTimeout: true, starved: true },
    { declared: true, failLandscape: false, requireReplay: false, tapTimeout: true, starvesDuringTap: true },
    { declared: true, failLandscape: false, requireReplay: false, tapTimeout: true, starved: true, pageError: true },
    // #2180: the build plays, but its game menu cannot be left.
    { declared: true, failLandscape: false, requireReplay: false, noLeaveGame: true },
    // #2180: a declared screen that forgot Back.
    { declared: true, failLandscape: false, requireReplay: false, brokenScreen: true },
  ])(
    'checks direct play after capture ($declared, landscape failure $failLandscape, replay required $requireReplay)',
    async ({
      declared,
      failLandscape,
      requireReplay,
      starved,
      memoryExceeded,
      pageError,
      closeStuck,
      firstPageError,
      tapTimeout,
      starvesDuringTap,
      noLeaveGame,
      brokenScreen,
    }) => {
      const root = tempDir();
      try {
        const env = join(root, 'env');
        mkdirSync(env);
        writeFileSync(
          join(env, 'api.env'),
          'OGM_APP_ORIGIN=https://app.example.test\nOGM_GAMES_ORIGIN=https://games.example.test\nOGM_API_PORT=4300\nOGM_INTERNAL_TOKEN=internal\n',
        );
        writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=value\n');
        vi.stubGlobal(
          'fetch',
          vi.fn(
            async () =>
              new Response(
                JSON.stringify({
                  playArea: { tap: tapTimeout ? 'Play' : '', ...(declared ? { directToPlay: true } : {}) },
                  controlBindings: { KeyD: 'move.right' },
                  ...(brokenScreen ? { screens: [{ id: 'lobby', tap: 'Online VS' }] } : {}),
                }),
                { status: 200 },
              ),
          ),
        );
        acquireSlot.mockReset().mockResolvedValue({ release: vi.fn() });
        pageExceededMemory.mockResolvedValue(!!memoryExceeded);
        const flat = (color: string) =>
          sharp({ create: { width: 32, height: 32, channels: 3, background: color } })
            .png()
            .toBuffer();
        const before = await sharp(await flat('#000'))
          .composite([
            {
              input: await sharp(await flat('#fff'))
                .resize(16, 32)
                .toBuffer(),
              left: 16,
              top: 0,
            },
          ])
          .png()
          .toBuffer();
        const moved = await sharp(await flat('#fff'))
          .composite([
            {
              input: await sharp(await flat('#000'))
                .resize(16, 32)
                .toBuffer(),
              left: 16,
              top: 0,
            },
          ])
          .png()
          .toBuffer();
        let contextCount = 0;
        let budgetProbes = 0;
        const goto = vi.fn();
        const newContext = vi.fn(async () => {
          contextCount += 1;
          if (failLandscape && contextCount === 2) throw new Error('landscape unavailable');
          let shots = 0;
          const page = {
            route: vi.fn(),
            on: vi.fn((_event: string, handler: (error: Error) => void) => {
              if (pageError || (firstPageError && contextCount === 1)) handler(new Error('broken game'));
            }),
            goto,
            waitForFunction: vi.fn(),
            isClosed: () => false,
            waitForTimeout: vi.fn(),
            evaluate: vi.fn(async (evaluate: () => unknown) => {
              if (evaluate.name === 'waitForFrameBudget')
                return starved || (starvesDuringTap && ++budgetProbes > 1)
                  ? { met: false, gaps: [9_700, 9_650, 650] }
                  : { met: true, gaps: [16] };
              if (evaluate.name === 'samplePlayFrames' && (memoryExceeded || closeStuck))
                throw new Error('page closed');
              return evaluate.name === 'samplePlayFrames'
                ? starved
                  ? 0
                  : 30
                : evaluate.toString().includes('captureReplay')
                  ? undefined
                  : {
                      bridge: 'ready',
                      trace: [
                        { dir: 'in', t: 'load.frame', ms: 1, n: 1 },
                        { dir: 'in', t: 'load.done', ms: 2, n: 1 },
                      ],
                    };
            }),
            /* Try again is never shown; Leave game is found by name (#2213) unless the menu lacks it. */
            getByRole: (_role: string, options?: { name?: string }) => {
              const leave = options?.name === 'Leave game' && !noLeaveGame;
              const found = {
                isVisible: async () => leave,
                waitFor: async () => {
                  if (!leave) throw new Error('not visible');
                },
                or: () => found,
                filter: () => found,
                first: () => found,
              };
              return found;
            },
            frameLocator: vi.fn(() => ({
              getByText: () => ({
                filter: () => ({
                  first: () => ({
                    tap: async () => {
                      if (brokenScreen) return;
                      throw Object.assign(
                        new Error('locator.tap: Timeout exceeded.\n  - element was detached from the DOM, retrying'),
                        { name: 'TimeoutError' },
                      );
                    },
                  }),
                }),
              }),
            })),
            locator: (selector: string) =>
              selector === '.game-frame'
                ? { boundingBox: async () => ({ x: 0, y: 0, width: 100, height: 100 }) }
                : {
                    first: () => ({
                      boundingBox: async () => null,
                      isVisible: async () => false,
                      waitFor: async () => {
                        throw new Error('not visible');
                      },
                    }),
                  },
            screenshot: async () => (++shots === 6 ? moved : before),
            keyboard: { down: vi.fn(), up: vi.fn() },
            mouse: { move: vi.fn(), down: vi.fn(), up: vi.fn() },
          };
          return {
            addCookies: vi.fn(),
            addInitScript: vi.fn(),
            newPage: async () => page,
            newCDPSession: vi.fn(async () => ({})),
            close: vi.fn(),
          };
        });
        launch.mockReset().mockResolvedValue({
          newContext,
          close: closeStuck
            ? vi.fn(() => (firstPageError && contextCount === 1 ? Promise.resolve() : new Promise(() => {})))
            : vi.fn(),
        });
        const ctx = {
          cwd: root,
          assetsRoot: null,
          skillsDir: null,
          config: { verifySoftwareGl: true, verifyQueue: true },
          json: false,
          limit: 10,
          fields: null,
          out() {},
          err() {},
          emit() {},
          blobRoot: null,
          env: { OGM_ENV_DIR: env },
          onTestTimeout: vi.fn(),
        };
        expect(
          await command.run(ctx, ['game', 'build'], {
            out: 'out',
            timeout: 170,
            stall: 0,
            'require-replay': requireReplay,
          }),
        ).toBe(
          pageError || firstPageError || (tapTimeout && !starved && !starvesDuringTap)
            ? 1
            : starved || starvesDuringTap || closeStuck
              ? 75
              : failLandscape || requireReplay || memoryExceeded || noLeaveGame || brokenScreen
                ? 1
                : 0,
        );
        expect(launch).toHaveBeenCalledWith();
        if (closeStuck)
          expect(ctx.onTestTimeout).toHaveBeenCalledWith(pageError || firstPageError || tapTimeout ? 1 : 75);
        expect(newContext).toHaveBeenCalledWith(
          expect.objectContaining({
            deviceScaleFactor: 1,
            hasTouch: true,
            userAgent: 'iPhone WebKit test agent',
          }),
        );
        const report = JSON.parse(readFileSync(join(root, 'out/play-check.json'), 'utf8'));
        const starvedLine =
          'phone: inconclusive: renderer starved (software compositing): no two animation frames within 1000 ms over 20 s (frame gaps 9700, 9650, 650 ms)';
        // A renderer too starved to settle a tap is no verdict on the game, but the game's own error still is.
        if (tapTimeout && starved && pageError)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: game/shell problem: pageerror: broken game'),
            expect.stringContaining('phone: the check stopped: inconclusive: renderer starved'),
            expect.stringContaining('phone-landscape: game/shell problem: pageerror: broken game'),
            expect.stringContaining('phone-landscape: the check stopped: inconclusive: renderer starved'),
          ]);
        else if (tapTimeout && (starved || starvesDuringTap)) expect(report.failures).toEqual([starvedLine]);
        // A failed tap is the verdict: a frame probe after it is no evidence of the host.
        else if (tapTimeout && closeStuck)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: the check stopped: check/host problem: browser could not close'),
            expect.stringContaining(
              'phone: game/shell problem: could not tap "Play" (element was detached from the DOM',
            ),
          ]);
        else if (tapTimeout)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: game/shell problem: could not tap "Play"'),
            expect.stringContaining('phone-landscape: game/shell problem: could not tap "Play"'),
          ]);
        else if (noLeaveGame)
          expect(report.failures).toEqual([
            'phone: game/shell problem: the game menu has no Leave game (game game, build build)',
            'phone-landscape: game/shell problem: the game menu has no Leave game (game game, build build)',
          ]);
        else if (firstPageError)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: game/shell problem: pageerror: broken game'),
            expect.stringContaining('phone-landscape: inconclusive: host frame rate'),
          ]);
        else if (closeStuck && pageError)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: game/shell problem: pageerror: broken game'),
            expect.stringContaining('phone: the check stopped: check/host problem: browser could not close'),
          ]);
        else if (closeStuck)
          expect(report.failures).toEqual([expect.stringContaining('phone: inconclusive: host frame rate')]);
        else if (pageError)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: game/shell problem: pageerror: broken game'),
            expect.stringContaining('phone-landscape: game/shell problem: pageerror: broken game'),
          ]);
        else if (memoryExceeded)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: the check stopped: page exceeded 4 GB'),
            expect.stringContaining('phone-landscape: the check stopped: page exceeded 4 GB'),
          ]);
        else if (starved)
          expect(report.failures).toEqual([expect.stringContaining('phone: inconclusive: host frame starvation')]);
        else if (requireReplay)
          expect(report.failures).toEqual([
            expect.stringContaining('phone: the check stopped: required replay capture is unavailable'),
            expect.stringContaining('phone-landscape: the check stopped: required replay capture is unavailable'),
          ]);
        else if (failLandscape)
          expect(report.failures).toEqual([
            expect.stringContaining('phone-landscape: the check stopped: check/host problem: landscape unavailable'),
          ]);
        else if (brokenScreen) {
          expect(report.failures).toEqual([
            'phone: game/shell problem: screen "lobby" has no Back (game game, build build)',
          ]);
          /* The walk reopens the title without restoring what the check just played. */
          expect(goto).toHaveBeenCalledWith(expect.stringContaining('&fresh=1'), expect.anything());
        } else expect(report.failures).toEqual([]);
        /* A build declaring no screen says its Back went unchecked rather than passing in silence. */
        const noScreens = 'phone: no screen between the title and play is declared, so Back was not checked';
        if (!declared) expect(report.unchecked).toContain(noScreens);
        expect(report.unchecked.filter((line: string) => line !== noScreens)).toHaveLength(declared ? 0 : 2);
        expect(
          report.viewports.every(
            (v: { observation: { tapPathDeclared: boolean } }) => v.observation.tapPathDeclared === declared,
          ),
        ).toBe(true);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
    60_000,
  );
});
