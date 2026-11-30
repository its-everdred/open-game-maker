import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

test('keeps a tall optimized logo centered above the progress bar in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const css = readFileSync(new URL('../src/routes/game/game.css', import.meta.url), 'utf8');
  await page.setContent(`
    <style>html, body { margin: 0; width: 100%; height: 100%; } ${css}</style>
    <div class="game-loading-layer">
      <div class="game-loading-glass">
        <div class="game-loading-logo-area">
          <picture class="game-display-picture">
            <img class="game-loading-logo" width="854" height="1141" alt="" />
          </picture>
        </div>
        <div class="game-loading-progress"></div>
      </div>
    </div>
  `);
  const area = await page.locator('.game-loading-logo-area').boundingBox();
  const logo = await page.locator('.game-loading-logo').boundingBox();
  const progress = await page.locator('.game-loading-progress').boundingBox();
  expect(area).not.toBeNull();
  expect(logo).not.toBeNull();
  expect(progress).not.toBeNull();
  expect(logo!.y).toBeGreaterThanOrEqual(area!.y);
  expect(logo!.y + logo!.height).toBeLessThanOrEqual(progress!.y);
  expect(Math.abs(logo!.y + logo!.height / 2 - (area!.y + area!.height / 2))).toBeLessThan(1);
});
