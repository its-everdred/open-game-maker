import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

const launchWebkit = vi.hoisted(() => vi.fn());
const measureBlankFrameRate = vi.hoisted(() => vi.fn().mockResolvedValue(60));
const measureRenderedFrameRate = vi.hoisted(() => vi.fn().mockResolvedValue(60));
vi.mock('@ogm/gm-verify', () => ({ launchWebkit }));
vi.mock('../src/qa-frame-control.js', () => ({ measureBlankFrameRate, measureRenderedFrameRate }));
import { command } from '../src/commands/qa/resume-check.js';

afterEach(() => {
  launchWebkit.mockReset();
  measureBlankFrameRate.mockReset().mockResolvedValue(60);
  measureRenderedFrameRate.mockReset().mockResolvedValue(60);
});

it('reports host starvation as inconclusive without running resume samples', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-control-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    const newContext = vi.fn();
    const close = vi.fn();
    launchWebkit.mockResolvedValueOnce({ newContext, close });
    measureBlankFrameRate.mockResolvedValueOnce(19);
    const out = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out,
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(75);
    expect(JSON.parse(out.mock.calls[0]![0])).toMatchObject({
      verdict: 'inconclusive',
      failures: ['inconclusive: host frame starvation (control 19 fps)'],
    });
    expect(newContext).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('rechecks the host after the background wait before sampling resume', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-control-later-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    measureBlankFrameRate
      .mockResolvedValueOnce(60)
      .mockResolvedValueOnce(60)
      .mockResolvedValueOnce(19)
      .mockResolvedValueOnce(19);
    const selected = {
      count: vi.fn().mockResolvedValue(1),
      waitFor: vi.fn(),
      getAttribute: vi.fn().mockResolvedValue('g_1'),
    };
    const cell = { first: () => ({ waitFor: vi.fn() }), filter: () => selected };
    const waitForTimeout = vi.fn();
    const page = { on() {}, goto: vi.fn(), locator: () => cell, evaluate: vi.fn(), waitForTimeout };
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockResolvedValue({ addCookies: vi.fn(), newPage: () => page, close: vi.fn() }),
      close: vi.fn(),
    });
    const out = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out,
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(75);
    expect(waitForTimeout).toHaveBeenCalledWith(30_000);
    expect(JSON.parse(out.mock.calls[0]![0]).verdict).toBe('inconclusive');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it.each([
  [4, 75],
  [60, 1],
])('classifies a missing resume frame with rendered control %i fps', async (fps, expected) => {
  const home = mkdtempSync(join(tmpdir(), 'resume-render-control-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    measureRenderedFrameRate.mockResolvedValueOnce(fps).mockResolvedValueOnce(fps);
    const selected = {
      count: vi.fn().mockResolvedValue(1),
      waitFor: vi.fn(),
      getAttribute: vi.fn().mockResolvedValue('g_1'),
    };
    const cell = { first: () => ({ waitFor: vi.fn() }), filter: () => selected };
    const page = {
      on() {},
      goto: vi.fn(),
      locator: () => cell,
      evaluate: vi.fn().mockResolvedValue(null),
      waitForTimeout: vi.fn(),
    };
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockResolvedValue({ addCookies: vi.fn(), newPage: () => page, close: vi.fn() }),
      close: vi.fn(),
    });
    const out = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out,
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(expected);
    expect(measureRenderedFrameRate).toHaveBeenCalled();
    const report = JSON.parse(out.mock.calls[0]![0]);
    if (fps < 20)
      expect(report.failures).toContain(`inconclusive: host frame starvation (rendered control ${fps} fps)`);
    else expect(report.failures).toContain('phone: selected game did not return within 1 s after 30 s');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('reports a browser failure as a failed check and writes its report', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-command-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    const close = vi.fn();
    measureBlankFrameRate.mockResolvedValueOnce(20);
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockRejectedValue(new Error('browser unavailable\ntrace')),
      close,
    });
    const err = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err,
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(1);
    expect(err).toHaveBeenCalledWith('fail: resume check failed: browser unavailable');
    expect(JSON.parse(readFileSync(join(home, 'out/resume-check.json'), 'utf8')).failures).toEqual([
      'resume check failed: browser unavailable',
    ]);
    expect(close).toHaveBeenCalled();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('emits one JSON failure preserving both the browser and shutdown errors', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-close-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockRejectedValue(new Error('browser unavailable')),
      close: vi.fn().mockRejectedValue(new Error('close failed')),
    });
    const out = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out,
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(1);
    expect(out).toHaveBeenCalledTimes(1);
    expect(JSON.parse(out.mock.calls[0]![0]).failures).toEqual([
      'resume check failed: browser unavailable',
      'browser close failed: close failed',
    ]);
    expect(JSON.parse(readFileSync(join(home, 'out/resume-check.json'), 'utf8')).failures).toHaveLength(2);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('reports a failure even if the report path cannot be written', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-unwritable-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockImplementation(async () => {
        mkdirSync(join(home, 'out/resume-check.json'), { recursive: true });
        throw new Error('browser unavailable');
      }),
      close: vi.fn(),
    });
    const err = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: false,
        limit: 10,
        fields: null,
        out() {},
        err,
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(1);
    expect(err).toHaveBeenCalledWith('fail: resume check failed: browser unavailable');
    expect(err).toHaveBeenCalledWith(expect.stringContaining('fail: could not write resume report:'));
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('retains the viewport failure when context cleanup also fails', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-context-close-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockResolvedValue({
        addCookies: vi.fn(),
        newPage: vi
          .fn()
          .mockResolvedValue({ on() {}, goto: vi.fn().mockRejectedValue(new Error('navigation failed')) }),
        close: vi.fn().mockRejectedValue(new Error('context disconnected')),
      }),
      close: vi.fn(),
    });
    const out = vi.fn();
    const code = await command.run(
      {
        cwd: home,
        home,
        assetsRoot: null,
        skillsDir: null,
        config: { verifySoftwareGl: true, verifyQueue: true },
        json: true,
        limit: 10,
        fields: null,
        out,
        err() {},
        emit() {},
        blobRoot: null,
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(code).toBe(1);
    expect(out).toHaveBeenCalledTimes(1);
    expect(JSON.parse(out.mock.calls[0]![0]).failures).toEqual([
      'resume check failed: navigation failed; context close failed: context disconnected',
    ]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

it('opens the first tile with a touchscreen tap without waiting for animation frames', async () => {
  const home = mkdtempSync(join(tmpdir(), 'resume-tap-'));
  try {
    const env = join(home, '.config/ogm/env');
    mkdirSync(env, { recursive: true });
    writeFileSync(join(env, 'api.env'), 'OGM_APP_ORIGIN=https://app.example.test\n');
    writeFileSync(join(env, 'qa.env'), 'OGM_QA_SESSION_COOKIE_NAME=session\nOGM_QA_SESSION_COOKIE=test\n');
    const tap = vi.fn();
    const child = {};
    const obstruction = {};
    const hitTest = vi.fn().mockReturnValueOnce(obstruction).mockReturnValue(child);
    vi.stubGlobal('document', { elementFromPoint: hitTest });
    vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible' }));
    const button = {
      isConnected: true,
      disabled: false,
      getBoundingClientRect: () => ({ left: 30, top: 50, width: 100, height: 100 }),
      contains: (element: unknown) => element === child,
    };
    const tile = { evaluate: vi.fn().mockImplementation((callback) => callback(button)) };
    const cell = { first: () => cell, waitFor: vi.fn(), locator: () => tile };
    const selected = {
      count: vi.fn().mockResolvedValue(0),
      waitFor: vi.fn().mockImplementation(async () => {
        await new Promise((done) => setTimeout(done, 250));
        throw new Error('stop');
      }),
    };
    const page = {
      on() {},
      goto: vi.fn(),
      touchscreen: { tap },
      locator: (selector: string) =>
        selector === '.games-screen [role="gridcell"][data-game-id]' ? { ...cell, filter: () => selected } : {},
    };
    launchWebkit.mockResolvedValueOnce({
      newContext: vi.fn().mockResolvedValue({ addCookies: vi.fn(), newPage: () => page, close: vi.fn() }),
      close: vi.fn(),
    });
    await command.run(
      {
        cwd: home,
        home,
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
        blocklistFile: null,
        env: {},
      },
      [],
      { app: 'https://app.example.test', out: 'out' },
    );
    expect(tap).toHaveBeenCalledWith(80, 100);
    expect(hitTest).toHaveBeenCalledWith(80, 100);
    expect(hitTest.mock.calls.length).toBeGreaterThan(2);
  } finally {
    vi.unstubAllGlobals();
    rmSync(home, { recursive: true, force: true });
  }
});
