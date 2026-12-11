import { expect, test } from '@playwright/test';
import { installAuthRoutes } from './fixtures/auth-routes';
import { installFrameAssetApi } from './support/mock-game-api';

test('opens the signed-in ticket workspace in an isolated frame at the requested scenario', async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/me')
      return route.fulfill({ json: { capability: 'creator', name: 'Visitor', nameSetupRequired: false } });
    if (path === '/api/v1/games/live-resolve/demo/12')
      return route.fulfill({ json: { game: { id: 'g_demo', slug: 'demo', title: 'Demo' } } });
    if (path === '/api/v1/games/g_demo/live/12')
      return route.fulfill({
        json: {
          gameId: 'g_demo',
          version: '22222222-2222-2222-2222-222222222222',
          design: { rev: 0, doc: { schemaVersion: 1, globals: {}, entities: {} } },
        },
      });
    return route.fulfill({ status: 404, json: { error: 'not_mocked' } });
  });
  await installFrameAssetApi(page);
  await page.route(
    '**/api/v1/artifacts/live-bytes/g_demo/12/22222222-2222-2222-2222-222222222222/index.html*',
    (route) =>
      route.fulfill({
        contentType: 'application/octet-stream',
        headers: { 'x-ogm-asset-content-type': 'text/html', 'x-ogm-transformed-integrity': 'identity' },
        body: '<!doctype html><html><head><title>Live fixture</title></head><body>Authenticated live fixture</body></html>',
      }),
  );
  await page.goto('/live/demo/12?scenario=yard');
  const frame = page.locator('iframe[title="Game"]');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-pointer-lock');
  await expect(frame).not.toHaveAttribute('src');
  await expect
    .poll(() =>
      page.frames().some((item) => {
        const url = new URL(item.url());
        return (
          url.pathname === '/frame-bootstrap/g_demo/22222222-2222-2222-2222-222222222222/index.html' &&
          url.searchParams.get('scenario') === 'yard'
        );
      }),
    )
    .toBe(true);
  await expect(page.frameLocator('iframe[title="Game"]').getByText('Authenticated live fixture')).toBeVisible();
});
