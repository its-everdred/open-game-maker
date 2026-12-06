/**
 * The host's pause menu for `gm design parity` (#2092): games such as Blobs send `host.pause` and the shell draws the
 * menu outside the game frame, so its parts are read from the shell page, where they carry `data-part` names.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, Page } from 'playwright';
import type { DesignDoc } from '@ogm/contracts/browser';
import { captureFile } from '../../../apps/web/e2e/support/shell-capture-files';
import { serveStatic } from '../src/server';
import { openShell } from './open-shell';

export type PartBox = { x: number; y: number; w: number; h: number };

/** Hide or show the page in the shell and every frame, as switching apps does. */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  for (const frame of page.frames())
    await frame.evaluate((value) => {
      if (value) {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      } else {
        Reflect.deleteProperty(document, 'visibilityState');
        Reflect.deleteProperty(document, 'hidden');
      }
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
}

/**
 * Pause solo play and read the settled menu's part boxes in page CSS pixels. Switching away and back opens the same
 * play menu a game's `host.pause` does and holds it open, for any game (the Menu orb opens the studio menu instead).
 */
export async function readHostPauseParts(page: Page): Promise<Record<string, PartBox>> {
  const panel = page.locator('[data-part="panel"]');
  await setHidden(page, true);
  await panel.waitFor({ state: 'visible', timeout: 30_000 });
  await setHidden(page, false);
  /* The sheet animates in; boxes read mid-entrance differ frame to frame. */
  await panel.evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
  });
  return panel.evaluate(() => {
    const parts: Record<string, PartBox> = {};
    for (const element of document.querySelectorAll('[data-part]')) {
      const name = element.getAttribute('data-part')!;
      if (Object.hasOwn(parts, name)) throw new Error(`duplicate data-part: ${name}`);
      const box = element.getBoundingClientRect();
      parts[name] = { x: box.x, y: box.y, w: box.width, h: box.height };
    }
    return parts;
  });
}

/** A local build inside the real web app, paused: the screenshot and the pause menu's part boxes. */
export async function captureHostPause(
  browser: Browser,
  options: { dist: string; width: number; height: number; scenario: string | undefined },
): Promise<{ image: Buffer; parts: Record<string, PartBox>; errors: string[] }> {
  const design = JSON.parse(readFileSync(resolve(options.dist, 'design/design.json'), 'utf8')) as DesignDoc;
  const manifestFile = captureFile(options.dist, 'manifest.json');
  const manifest = manifestFile ? (JSON.parse(readFileSync(manifestFile, 'utf8')) as { title?: unknown }) : {};
  const web = fileURLToPath(new URL('./web/', import.meta.url));
  const server = await serveStatic(web);
  try {
    const { context, page, errors } = await openShell(browser, {
      game: { dist: options.dist },
      server,
      web,
      design,
      title: typeof manifest.title === 'string' ? manifest.title : 'Local game',
      width: options.width,
      height: options.height,
      deviceScaleFactor: 1,
      scenario: options.scenario,
    });
    try {
      await page.waitForFunction(() => document.querySelector('.game-loading-layer:not(.is-done)') === null, null, {
        timeout: 120_000,
      });
      const parts = await readHostPauseParts(page);
      return { image: await page.screenshot(), parts, errors: [...errors] };
    } finally {
      await context.close();
    }
  } finally {
    await server.close();
  }
}
