import { expect, test } from '@playwright/test';

import { installAuthRoutes } from './fixtures/auth-routes';
import { installNewRoutes } from './fixtures/new-routes';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('Adjust keeps large catalogue images inside the phone viewport', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'this test sets the viewport');
  await page.setViewportSize({ width: 390, height: 844 });
  await installAuthRoutes(page, { signedIn: true, github: 'kim' });
  await installNewRoutes(page);
  await page.route('**/blobs/sha256/*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#458588"/></svg>',
    }),
  );
  await page.goto('/new?step=adjust');

  const tileImage = page.locator('.adjust-groups img').first();
  await expect
    .poll(() => tileImage.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 15_000 })
    .toBe(1200);
  const want = page.getByRole('button', { name: 'Want SmallScaleInt', exact: true });
  await expect(want).toBeInViewport();
  const next = page.getByRole('button', { name: 'Next' });
  await expect(next).toBeInViewport();
  await expect(next.locator('svg')).toHaveCSS('width', '24px');
  await expect(next.locator('svg')).toHaveCSS('height', '24px');
  const grid = await page.locator('.adjust-groups').boundingBox();
  expect(grid!.x).toBeGreaterThanOrEqual(0);
  expect(grid!.x + grid!.width).toBeLessThanOrEqual(390);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(want).toBeInViewport({ ratio: 0.8 });
  expect((await next.boundingBox())!.y).toBeLessThan(80);
});

test('landscape font panes keep separate choices and expand side by side on desktop', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'this test sets both viewports');
  await page.setViewportSize({ width: 844, height: 390 });
  await installAuthRoutes(page, { signedIn: true, github: 'kim' });
  await installNewRoutes(page);
  const fonts = [
    { id: 'alder', family: 'Alder', category: 'serif' },
    { id: 'tilia', family: 'Tilia', category: 'sans' },
  ];
  await page.route('**/api/catalog/assets?kind=font&*', (route) =>
    route.fulfill({
      json: {
        assets: fonts.map(({ id, family, category }) => ({
          id,
          title: family,
          pack: { id: 'local', title: 'Local test fonts' },
          license: 'OFL',
          rights: { uses: ['in-game'] },
          font: { family, style: 'Regular', weight: 400, italic: false, categories: [category] },
          previews: { source: `/api/catalog/media/${id}` },
        })),
        nextCursor: null,
      },
    }),
  );
  await page.route('**/api/catalog/media/*', (route) => route.fulfill({ status: 404 }));
  await page.goto('/new?step=fonts');

  const slots = page.getByRole('group', { name: 'Font to edit' });
  const title = page.getByRole('region', { name: 'Title font' });
  const gameText = page.getByRole('region', { name: 'Game text font' });
  await expect(title).toBeVisible();
  await expect(gameText).toBeHidden();
  await expect(slots.getByRole('button', { name: 'Title' })).toHaveAttribute('aria-pressed', 'true');
  const preview = page.getByRole('img', { name: 'New game. Your game' });
  const [previewBox, titleBox] = await Promise.all([preview.boundingBox(), title.boundingBox()]);
  expect(previewBox?.width).toBeCloseTo(330, 0);
  expect(previewBox!.x + previewBox!.width).toBeLessThan(titleBox!.x);
  await expect(title.getByRole('button', { name: 'Alder' })).toBeInViewport({ ratio: 0.98 });
  const columnCount = await title
    .locator('.new-font-grid')
    .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  expect(columnCount).toBe(4);
  await title.getByRole('textbox', { name: 'Search title fonts' }).fill('Alder');
  await expect(title.getByRole('button', { name: 'Tilia' })).toBeHidden();
  await title.getByRole('button', { name: 'Alder' }).click();

  await slots.getByRole('button', { name: 'Game text' }).click();
  await expect(title).toBeHidden();
  const sansFilter = gameText.getByRole('button', { name: 'sans' });
  await sansFilter.click();
  await expect(sansFilter).toHaveClass(/ogm-toggle/);
  await expect(sansFilter).toHaveAttribute('aria-pressed', 'true');
  await gameText.getByRole('textbox', { name: 'Search game text fonts' }).fill('Tilia');
  await expect(gameText.getByRole('button', { name: 'Alder' })).toBeHidden();
  await gameText.getByRole('button', { name: 'Tilia' }).click();
  await slots.getByRole('button', { name: 'Title' }).click();
  await expect(title.getByRole('textbox', { name: 'Search title fonts' })).toHaveValue('Alder');
  await expect(title.getByRole('button', { name: 'Alder' })).toHaveAttribute('aria-pressed', 'true');
  await title.getByRole('button', { name: 'Clear title font search' }).click();
  await expect(title.getByRole('textbox', { name: 'Search title fonts' })).toBeFocused();
  await expect(title.getByRole('textbox', { name: 'Search title fonts' })).toHaveValue('');
  await expect(title.getByRole('button', { name: 'Tilia' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(slots).toBeHidden();
  await expect(gameText.getByRole('textbox', { name: 'Search game text fonts' })).toHaveValue('Tilia');
  await expect(gameText.getByRole('button', { name: 'Tilia' })).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveCSS('height', '260px');
  const [desktopTitle, desktopText] = await Promise.all([title.boundingBox(), gameText.boundingBox()]);
  expect(desktopTitle!.y).toBeCloseTo(desktopText!.y, 0);
  expect(desktopTitle!.x + desktopTitle!.width).toBeLessThan(desktopText!.x);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/step=sound/);
});
