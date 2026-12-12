import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __autoPads: { press(index: number): void; release(index: number): void; unplug(): void };
  }
}

async function injectGamepad(page: Page) {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = {
      id: 'Chrome standard injected pad',
      index: 0,
      connected: false,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons,
      timestamp: 0,
    };
    const set = (index: number, pressed: boolean) => {
      buttons[index] = { pressed, touched: pressed, value: pressed ? 1 : 0 };
      pad.timestamp = performance.now();
    };
    window.__autoPads = {
      press(index) {
        pad.connected = true;
        set(index, true);
      },
      release(index) {
        set(index, false);
      },
      unplug() {
        pad.connected = false;
      },
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => (pad.connected ? [pad] : []) });
  });
}

async function gameReady(page: Page) {
  await injectGamepad(page);
  await page.goto('/?template=menu&controls=gameplay');
  const game = page.frameLocator('iframe[title="Game"]');
  await expect(game.locator('#play')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__host.loads.includes('load.frame'))).toBe(true);
  return game;
}

const attack = (page: Page) => page.locator('[data-action="attack"]');

test.describe('phone inputs', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Auto stays hidden while gamepad is idle and responds to real iframe touch and keyboard', async ({ page }) => {
    const game = await gameReady(page);
    await expect(attack(page)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('auto-touch.png') });
    await page.evaluate(() => window.__autoPads.press(0));
    await expect(attack(page)).toBeHidden();
    await page.evaluate(() => window.__autoPads.release(0));
    await page.waitForTimeout(10_100);
    await expect(attack(page)).toBeHidden();
    await page.screenshot({ path: test.info().outputPath('auto-pad.png') });
    const iframe = await page.locator('iframe[title="Game"]').boundingBox();
    if (!iframe) throw new Error('Game iframe has no visible bounds');
    await page.touchscreen.tap(iframe.x + iframe.width / 2, iframe.y + iframe.height / 4);
    await expect(attack(page)).toBeVisible();
    await game.locator('#play').focus();
    await page.keyboard.press('KeyW');
    await expect(attack(page)).toBeHidden();
  });

  test('the last claimed pad restores touch and opens pause once', async ({ page }) => {
    await gameReady(page);
    await page.evaluate(() => window.__autoPads.press(0));
    await expect(attack(page)).toBeHidden();
    await page.evaluate(() => window.__autoPads.unplug());
    await expect(attack(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__host.padsLost)).toBe(1);
  });

  test('Hide blocks touch frames from the former button position', async ({ page }) => {
    await gameReady(page);
    const jump = attack(page);
    await expect(jump).toBeVisible();
    const bounds = (await jump.boundingBox())!;
    await page.evaluate(() =>
      window.__host.frame.setSettings({
        mute: false,
        volume: 1,
        textScale: 1,
        reduceMotion: false,
        onScreenControls: 'hide',
      }),
    );
    await expect(jump).toBeHidden();
    await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await expect.poll(() => page.evaluate(() => window.__host.touchFrames)).toBe(0);
    await page.screenshot({ path: test.info().outputPath('hide.png') });
  });
});

test('Show draws controls on a desktop before and after pad input', async ({ page }) => {
  await gameReady(page);
  await expect(attack(page)).toBeHidden();
  await page.evaluate(() =>
    window.__host.frame.setSettings({
      mute: false,
      volume: 1,
      textScale: 1,
      reduceMotion: false,
      onScreenControls: 'show',
    }),
  );
  await expect(attack(page)).toBeVisible();
  await page.evaluate(() => window.__autoPads.press(0));
  await expect.poll(() => page.evaluate(() => window.__host.frame.overlay.modality)).toBe('pad');
  await expect(attack(page)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('show-desktop.png') });
});
