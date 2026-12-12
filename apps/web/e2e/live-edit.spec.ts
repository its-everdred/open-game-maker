import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { installAuthRoutes } from './fixtures/auth-routes';
import { installGameApi } from './support/mock-game-api';

type FixtureWindow = Window & { __liveEditFixture: { instance: string; messages: string[] } };
test.use({ serviceWorkers: 'block' });

test('play and edit keep the same running frame without a pause overlay', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await installGameApi(page);
  const fixture = readFileSync(new URL('./fixtures/live-edit-game.html', import.meta.url), 'utf8');
  await page.route('**/d/**/index.html*', (route) => route.fulfill({ contentType: 'text/html', body: fixture }));
  await page.goto('/g/game?mode=play&test');
  const mode = page.getByRole('group', { name: 'Mode' });
  await expect(mode).toBeVisible();
  const frame = page.frameLocator('.game-frame iframe');
  const instance = await frame
    .locator('body')
    .evaluate(() => (window as unknown as FixtureWindow).__liveEditFixture.instance);
  await mode.getByRole('button', { name: 'Edit' }).click();
  await expect
    .poll(() => frame.locator('body').evaluate(() => (window as unknown as FixtureWindow).__liveEditFixture.messages))
    .toContain('mode:edit');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toHaveCount(0);
  await mode.getByRole('button', { name: 'Play' }).click();
  await expect
    .poll(() => frame.locator('body').evaluate(() => (window as unknown as FixtureWindow).__liveEditFixture.messages))
    .toContain('mode:play');
  await mode.getByRole('button', { name: 'Edit' }).click();
  await expect(mode.getByRole('button', { name: 'Edit' })).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() =>
      frame
        .locator('body')
        .evaluate(
          () => (window as unknown as FixtureWindow).__liveEditFixture.messages.filter((t) => t === 'mode:edit').length,
        ),
    )
    .toBe(2);
  expect(
    await frame.locator('body').evaluate(() => (window as unknown as FixtureWindow).__liveEditFixture.instance),
  ).toBe(instance);
  await expect(page.getByRole('dialog', { name: 'Paused' })).toHaveCount(0);
});
