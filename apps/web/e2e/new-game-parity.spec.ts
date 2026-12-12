import { expect, test } from '@playwright/test';

import { installAuthRoutes } from './fixtures/auth-routes';
import { installNewRoutes } from './fixtures/new-routes';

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
  await title.getByRole('textbox', { name: 'Search title fonts' }).fill('Alder');
  await expect(title.getByRole('button', { name: 'Tilia' })).toBeHidden();
  await title.getByRole('button', { name: 'Alder' }).click();

  await slots.getByRole('button', { name: 'Game text' }).click();
  await expect(title).toBeHidden();
  await gameText.getByRole('button', { name: 'sans' }).click();
  await expect(gameText.getByRole('button', { name: 'Alder' })).toBeHidden();
  await gameText.getByRole('button', { name: 'Tilia' }).click();
  await slots.getByRole('button', { name: 'Title' }).click();
  await expect(title.getByRole('textbox', { name: 'Search title fonts' })).toHaveValue('Alder');
  await expect(title.getByRole('button', { name: 'Alder' })).toHaveAttribute('aria-pressed', 'true');

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(slots).toBeHidden();
  await expect(gameText.getByRole('button', { name: 'Tilia' })).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveCSS('height', '260px');
  const [desktopTitle, desktopText] = await Promise.all([title.boundingBox(), gameText.boundingBox()]);
  expect(desktopTitle!.y).toBeCloseTo(desktopText!.y, 0);
  expect(desktopTitle!.x + desktopTitle!.width).toBeLessThan(desktopText!.x);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/step=sound/);
});
