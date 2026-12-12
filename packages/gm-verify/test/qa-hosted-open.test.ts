import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import type { Browser } from 'playwright';
import { qaOpen } from '../src/qa/open.js';

it.each([
  { frameRenderer: 'GPU', verdict: 'pass', failures: [] },
  { frameRenderer: 'no WebGL', verdict: 'fail', failures: ['no WebGL'] },
] as const)(
  'measures the hosted iframe renderer $frameRenderer, not the app chrome',
  async ({ frameRenderer, verdict, failures }) => {
    const screenshot = vi.fn().mockResolvedValue(Buffer.from('frame'));
    const game = {
      url: () => 'https://games.example.test/frame-bootstrap/game/build/index.html',
      evaluate: vi
        .fn()
        .mockImplementation(async (fn: () => unknown) => (String(fn).includes('createElement') ? frameRenderer : true)),
      frameElement: vi.fn().mockResolvedValue({ screenshot }),
    };
    const page = {
      goto: vi.fn().mockResolvedValue({ ok: () => true }),
      on: vi.fn(),
      frames: () => [game],
      evaluate: vi
        .fn()
        .mockImplementation((fn: () => unknown) =>
          String(fn).includes('createElement') ? 'GPU' : { stddev: 12, changedFraction: null },
        ),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockRejectedValue(new Error('must not capture the shell')),
    };
    const context = { addCookies: vi.fn(), newPage: vi.fn().mockResolvedValue(page), close: vi.fn() };
    const browser = { newContext: vi.fn().mockResolvedValue(context) } as unknown as Browser;
    const outDir = mkdtempSync(join(tmpdir(), 'ogm-qa-open-'));
    const app = {
      url: 'https://app.example.test/g/game?build=build',
      cookie: { name: 'session', value: 'secret', url: 'https://app.example.test' },
    };
    const result = await qaOpen(browser, 'https://games.example.test/g/game/build/', {
      outDir,
      viewports: ['desktop'],
      app,
    });
    expect(result.verdict).toBe(verdict);
    expect(result.viewports[0]?.renderer).toBe(frameRenderer);
    expect(result.viewports[0]?.failures).toEqual(failures);
    expect(context.addCookies).toHaveBeenCalledWith([app.cookie]);
    expect(page.goto).toHaveBeenCalledWith(app.url, expect.anything());
    expect(screenshot).toHaveBeenCalled();
    expect(page.screenshot).not.toHaveBeenCalled();
    expect(readFileSync(join(outDir, 'qa-open.json'), 'utf8')).not.toContain('secret');
  },
);
