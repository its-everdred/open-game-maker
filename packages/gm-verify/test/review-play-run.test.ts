import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';

const launchWebkit = vi.hoisted(() => vi.fn());
const pageExceededMemory = vi.hoisted(() => vi.fn(async () => false));
vi.mock('../src/browser.js', () => ({ launchWebkit }));
vi.mock('../src/browser-scope.js', () => ({ pageExceededMemory }));
import { checkReviewPlay } from '../src/review-play.js';

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  pageExceededMemory.mockResolvedValue(false);
});

it('reports a scope OOM as a game failure instead of a tab crash', async () => {
  pageExceededMemory.mockResolvedValue(true);
  const browser = Object.assign(new EventEmitter(), {
    newContext: vi.fn(async () => {
      throw new Error('browser closed');
    }),
    close: vi.fn(async () => {}),
  });
  launchWebkit.mockResolvedValue(browser);
  expect(await checkReviewPlay('https://example.test/g/game')).toMatchObject({
    verdict: 'fail',
    reason: 'page exceeded 4 GB',
  });
});

it('taps the slice Play button before observing the exact scenario for 60 seconds', async () => {
  vi.useFakeTimers();
  const page = Object.assign(new EventEmitter(), {
    goto: vi.fn(async () => ({ ok: () => true })),
    getByRole: vi.fn(() => ({ waitFor: vi.fn(async () => {}), tap: tap })),
    frames: () => [],
    evaluate: vi.fn(async () => ({ seen: true, connected: true })),
  });
  const tap = vi.fn(async () => {});
  const context = {
    addInitScript: vi.fn(),
    addCookies: vi.fn(),
    newPage: vi.fn(async () => page),
    close: vi.fn(async () => {}),
  };
  const browser = Object.assign(new EventEmitter(), {
    newContext: vi.fn(async () => context),
    close: vi.fn(async () => {}),
  });
  launchWebkit.mockResolvedValue(browser);
  const url = 'https://example.test/g/game/play?build=b1&scenario=one';
  const pending = checkReviewPlay(url, undefined, 'session=test-value');
  await vi.advanceTimersByTimeAsync(61_000);
  const result = await pending;
  expect(page.goto).toHaveBeenCalledWith(url, expect.any(Object));
  expect(page.getByRole).toHaveBeenCalledWith('button', { name: 'Play', exact: true });
  expect(tap).toHaveBeenCalledOnce();
  expect(context.addCookies).toHaveBeenCalledWith([
    { name: 'session', value: 'test-value', url: 'https://example.test', httpOnly: true },
  ]);
  expect(JSON.stringify(result)).not.toContain('test-value');
  expect(result).toMatchObject({ verdict: 'pass', browser: 'webkit', url });
  expect(result.durationMs).toBeGreaterThanOrEqual(60_000);
  expect(browser.newContext).toHaveBeenCalledWith(
    expect.objectContaining({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      hasTouch: true,
    }),
  );
});

it('fails as a tab crash when the game frame disappears after its first frame', async () => {
  vi.useFakeTimers();
  const page = Object.assign(new EventEmitter(), {
    goto: vi.fn(async () => ({ ok: () => true })),
    frames: () => [],
    evaluate: vi
      .fn()
      .mockResolvedValueOnce({ seen: true, connected: true })
      .mockResolvedValue({ seen: true, connected: false }),
  });
  const context = { addInitScript: vi.fn(), newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
  const browser = Object.assign(new EventEmitter(), {
    newContext: vi.fn(async () => context),
    close: vi.fn(async () => {}),
  });
  launchWebkit.mockResolvedValue(browser);
  const pending = checkReviewPlay('https://example.test/g/game?build=b1');
  await vi.advanceTimersByTimeAsync(61_000);
  expect(await pending).toMatchObject({ verdict: 'fail', reason: 'WebKit tab crash' });
});

it('observes a full minute after a slow first frame', async () => {
  vi.useFakeTimers();
  const start = Date.now();
  const page = Object.assign(new EventEmitter(), {
    goto: vi.fn(async () => ({ ok: () => true })),
    frames: () => [],
    evaluate: vi.fn(async () => ({ seen: Date.now() - start >= 20_000, connected: true })),
  });
  const context = { addInitScript: vi.fn(), newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
  const browser = Object.assign(new EventEmitter(), {
    newContext: vi.fn(async () => context),
    close: vi.fn(async () => {}),
  });
  launchWebkit.mockResolvedValue(browser);
  const pending = checkReviewPlay('https://example.test/g/game?build=b1');
  await vi.advanceTimersByTimeAsync(81_000);
  const result = await pending;
  expect(result.verdict).toBe('pass');
  expect(result.durationMs).toBeGreaterThanOrEqual(80_000);
});

it('rejects a live generation that changes during observation', async () => {
  vi.useFakeTimers();
  const response = (version: string) => ({
    url: () => 'https://example.test/api/v1/games/game/live/42',
    ok: () => true,
    json: async () => ({ version }),
  });
  const page = Object.assign(new EventEmitter(), {
    goto: vi.fn(async () => {
      page.emit('response', response('first'));
      await Promise.resolve();
      page.emit('response', response('second'));
      return { ok: () => true };
    }),
    frames: () => [],
    evaluate: vi.fn(async () => ({ seen: true, connected: true })),
  });
  const context = { addInitScript: vi.fn(), newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
  const browser = Object.assign(new EventEmitter(), {
    newContext: vi.fn(async () => context),
    close: vi.fn(async () => {}),
  });
  launchWebkit.mockResolvedValue(browser);
  const pending = checkReviewPlay('https://example.test/live/game/42');
  await vi.advanceTimersByTimeAsync(61_000);
  expect(await pending).toMatchObject({ verdict: 'fail', reason: 'live generation changed during the check' });
});
