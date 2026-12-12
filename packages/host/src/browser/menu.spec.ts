import { expect, test, type Page } from '@playwright/test';

// Kevin plays on a phone: the title must start from the on-screen controller, a keyboard or a pad, not only a tap.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function openTitle(page: Page, profile?: string) {
  const query = new URLSearchParams({ template: 'menu', ...(profile ? { profile } : {}) });
  await page.goto(`/?${query}`);
  const game = page.frameLocator('iframe[title="Game"]');
  await expect(game.locator('#play[data-gm-focus]')).toBeVisible();
  const frame = page.frames().find((candidate) => candidate.url().includes('/g/menu-game/'))!;
  expect(await frame.evaluate(() => window.__started)).toBe(false);
  return { game, frame };
}

test('the on-screen A button starts the game from the title', async ({ page }) => {
  const { frame } = await openTitle(page);
  const a = page.locator('button[data-action="attack"]');
  await expect(a).toBeVisible();
  await a.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true });
  await a.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true });
  await expect.poll(() => frame.evaluate(() => window.__started)).toBe(true);
});

test('Enter starts the game from the title', async ({ page }) => {
  const { game, frame } = await openTitle(page);
  await game.locator('body').evaluate(() => window.focus());
  await page.keyboard.press('ArrowLeft');
  await expect(game.locator('#settings[data-gm-focus]')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect.poll(() => frame.evaluate(() => window.__started)).toBe(true);
});

async function connectPad(page: Page, id = 'simulated') {
  await page.addInitScript((id) => {
    if (window.top !== window) return;
    window.__pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    const pad = { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0] };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [{ ...pad, buttons: window.__pad.buttons }],
    });
  }, id);
}

async function pressPad(page: Page, index: number) {
  await page.evaluate((index) => Object.assign(window.__pad.buttons[index]!, { pressed: true, value: 1 }), index);
}

test("a connected gamepad's bottom face button starts the focused title", async ({ page }) => {
  await connectPad(page);
  const { game, frame } = await openTitle(page);
  await game.locator('#play').focus();
  expect(await frame.evaluate(() => document.hasFocus())).toBe(true);
  await pressPad(page, 0);
  await expect.poll(() => frame.evaluate(() => window.__started)).toBe(true);
});

test("the Miyoo profile's printed A starts the focused title", async ({ page }) => {
  await connectPad(page, 'OGM profile miyoo-mini-flip');
  const { game, frame } = await openTitle(page, 'miyoo-mini-flip');
  await game.locator('#play').focus();
  expect(await frame.evaluate(() => document.hasFocus())).toBe(true);
  await pressPad(page, 1);
  await expect.poll(() => frame.evaluate(() => window.__started)).toBe(true);
});

test("the Miyoo profile's printed B reaches the focused game without starting it", async ({ page }) => {
  await connectPad(page, 'OGM profile miyoo-mini-flip');
  const { game, frame } = await openTitle(page, 'miyoo-mini-flip');
  await game.locator('#play').focus();
  await pressPad(page, 0);
  await expect.poll(() => frame.evaluate(() => window.__pressedActions)).toContain('attack');
  expect(await frame.evaluate(() => window.__started)).toBe(false);
});
