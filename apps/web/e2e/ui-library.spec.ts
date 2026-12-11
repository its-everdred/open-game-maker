import { expect, test, type Page, type Route } from '@playwright/test';

import { installAuthRoutes } from './fixtures/auth-routes';
import { expectAmbientGradient } from './support/ambient-gradient';

/* The UI library catalogue (core #2422) is Kevin's and the agents' place to find shared components: admin only. */
test.use({ serviceWorkers: 'block' });

async function installMe(page: Page, platformRole: 'admin' | 'none') {
  await page.route('**/api/v1/**', (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/me') {
      return route.fulfill({
        json: { user: { id: 'u1', email: 'kim@example.com' }, platformRole, capability: 'creator' },
      });
    }
    return route.fulfill({ status: 404, json: { code: 'NOT_MOCKED', path } });
  });
}

test('opens a collection from its deep link for an admin', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await installMe(page, 'admin');

  await page.goto('/admin/ui#forms');

  await expect(page.getByRole('heading', { name: 'UI library' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Forms' })).toBeInViewport();
  for (const theme of ['dark', 'light']) {
    await expect(
      page.getByTestId(`specimen-glass-button-${theme}`).getByRole('button', { name: 'Edit' }),
    ).toBeVisible();
  }
});

test('switches and restores the app theme', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await installMe(page, 'admin');
  await page.goto('/admin/ui');
  const darkPill = page.getByTestId('specimen-legacy-pill-dark').locator('.glass-pill');
  const lightPill = page.getByTestId('specimen-legacy-pill-light').locator('.glass-pill');
  const darkInk = await darkPill.evaluate((element) => getComputedStyle(element).color);
  const lightInk = await lightPill.evaluate((element) => getComputedStyle(element).color);
  expect(darkInk).not.toBe(lightInk);
  await page.getByRole('switch', { name: 'Light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-ogm-theme', 'light');
  await expect(darkPill).toHaveCSS('color', darkInk);
  await expect(lightPill).toHaveCSS('color', lightInk);
  await page.getByRole('button', { name: 'Prism' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-ogm-theme', 'prism');
  await expect(page.getByTestId('specimen-legacy-pill-prism').locator('.glass-pill')).toHaveCSS('color', lightInk);
  await expectAmbientGradient(page.locator('.studio-backdrop > .glow-backdrop'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-ogm-theme', 'prism');
  await expect(page.getByRole('switch', { name: 'Light mode' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Prism' })).toHaveAttribute('aria-pressed', 'true');
});

test('paints the Prism loading surface before the app bundle runs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ogm.theme', 'prism'));
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/settings', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-ogm-theme', 'prism');
  await expect(page.locator('#initial-title-poster')).toHaveCSS('background-color', 'rgb(201, 163, 242)');
  await expect(page.locator('#initial-title-poster img')).toHaveCSS('visibility', 'hidden');
});

test('uses the shared rim on tinted cards as well as ordinary cards', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await installMe(page, 'admin');
  await page.goto('/admin/ui#cards');

  const cards = page.getByTestId('specimen-glass-pane-dark');
  const plain = cards.locator('.ogm-glass-pane').first();
  const tinted = cards.locator('.ogm-glass-pane.ogm-tint');
  await expect(tinted).toBeVisible();
  const rim = (element: Element) => getComputedStyle(element, '::before').backgroundImage;
  expect(await tinted.evaluate(rim)).toBe(await plain.evaluate(rim));
  expect(await tinted.evaluate(rim)).not.toBe('none');
  expect(await tinted.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(
    await plain.evaluate((element) => getComputedStyle(element).backgroundColor),
  );
});

test('keeps the catalogue behind admin access', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await installMe(page, 'none');

  await page.goto('/admin/ui');

  await expect(page).toHaveURL(/\/all$/, { timeout: 60_000 });
});
