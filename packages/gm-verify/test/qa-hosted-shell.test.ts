import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import type { DesignDoc } from '@ogm/contracts/browser';
import { expect, it, vi } from 'vitest';
import { openShell } from '../app-capture/open-shell.js';

it('opens hosted builds in the real app with the private session cookie', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gm-hosted-test-'));
  try {
    const credentialFile = join(dir, 'session.json');
    writeFileSync(credentialFile, JSON.stringify({ name: 'session', value: 'secret', url: 'https://app.example' }), {
      mode: 0o600,
    });
    const page = {
      on: vi.fn(),
      goto: vi.fn(),
      locator: vi.fn(() => ({ waitFor: vi.fn() })),
      waitForFunction: vi.fn(async () => ({ jsonValue: async () => 'ready' })),
    };
    const context = {
      exposeBinding: vi.fn(),
      addInitScript: vi.fn(),
      addCookies: vi.fn(),
      newPage: vi.fn(async () => page),
      close: vi.fn(),
    };
    const browser = { newContext: vi.fn(async () => context) } as unknown as Browser;
    await openShell(browser, {
      game: { url: 'https://app.example/g/game?build=abc', credentialFile },
      server: { url: 'http://127.0.0.1:10000/' },
      web: '/unused',
      design: {} as DesignDoc,
      title: '',
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      seed: 7,
    });
    expect(context.addCookies).toHaveBeenCalledWith([{ name: 'session', value: 'secret', url: 'https://app.example' }]);
    expect(page.goto).toHaveBeenCalledWith('https://app.example/g/game?build=abc&seed=7');
    expect(JSON.stringify(page.goto.mock.calls)).not.toContain('secret');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
