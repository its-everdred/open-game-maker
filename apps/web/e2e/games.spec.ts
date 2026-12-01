import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { installAuthRoutes } from './fixtures/auth-routes';
import { mockGamesRoutes } from './fixtures/games-routes';
import { commandFixture } from '../src/features/commands-inbox/fixtures';

test.setTimeout(90_000);
test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  await installAuthRoutes(page, { signedIn: true });
  await mockGamesRoutes(page);
  await page.route('**/api/v1/jobs?gameId=*', (route) => route.fulfill({ json: { jobs: [] } }));
  await page.route('**/api/v1/me/commands', (route) => route.fulfill({ json: { commands: [] } }));
  await page.route('**/api/v1/budget/status', (route) => route.fulfill({ json: { unitLabel: 'coins' } }));
});

for (const count of [0, 1]) {
  test(`shows only ${count} real games in the grid`, async ({ page }, testInfo) => {
    await page.goto(`/all?test&games=${count}`, { waitUntil: 'domcontentloaded' });
    const phone = (page.viewportSize()?.width ?? 0) <= 600;
    await expect(page.locator('.games-spotlight')).toHaveCount(0);
    if (count === 1) expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    await expect(page.locator('.home-hero')).toHaveCount(phone ? count : 0);
    if (!phone) await expect(page.locator('.games-landscape-lead')).toHaveCount(count);
    await expect(page.locator('.game-tile')).toHaveCount(phone ? 0 : count);
    await expect(page.getByRole('button', { name: /^Mossy Leap:/ })).toHaveCount(0);
    await testInfo.attach(`${testInfo.project.name}-${count}-games`, {
      body: await capture(page),
      contentType: 'image/png',
    });
  });
}

test('places the games grid behind the floating controls', async ({ page }, testInfo) => {
  await page.setViewportSize(
    testInfo.project.name === 'phone' ? { width: 390, height: 844 } : { width: 1180, height: 820 },
  );
  await page.goto('/all?test', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.games-spotlight')).toHaveCount(0);
  if (testInfo.project.name === 'phone') {
    await expect(page.locator('.home-hero')).toBeVisible();
    const hero = (await page.locator('.home-hero').boundingBox())!;
    const grid = (await page.locator('.games-grid').boundingBox())!;
    for (const selector of ['.studio-logo', '.studio-menu-button']) {
      const control = await page.locator(selector).boundingBox();
      if (control) expect(hero.y).toBeGreaterThanOrEqual(control.y + control.height);
    }
    expect(grid.y).toBeGreaterThanOrEqual(hero.y + hero.height);
    return;
  }
  const lead = (await page.locator('.games-landscape-lead').boundingBox())!;
  const grid = (await page.locator('.games-grid').boundingBox())!;
  expect(grid.y).toBeGreaterThanOrEqual(lead.y + lead.height);
});

test('shows the featured game and library in a landscape phone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/all?test', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Midnight Crumbs' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell')).toHaveCount(3);
  await page.getByRole('button', { name: /^Sky Delivery/ }).click();
  await expect(page.getByRole('button', { name: 'Close game' })).toBeVisible();
});

test('shows the featured game and library on desktop', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop layout assertion');
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/all?test', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Midnight Crumbs' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByRole('gridcell')).toHaveCount(3);
  await page.getByRole('button', { name: /^Sky Delivery/ }).click();
  await expect(page.getByRole('button', { name: 'Close game' })).toBeVisible({ timeout: 30_000 });
});

async function capture(page: import('@playwright/test').Page): Promise<Buffer> {
  const session = await page.context().newCDPSession(page);
  try {
    const { data } = await session.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    return Buffer.from(data, 'base64');
  } finally {
    await session.detach();
  }
}

test('keeps keyboard navigation when the initial jobs request finishes late', async ({ page }) => {
  let releaseJobs!: () => void;
  const jobsReady = new Promise<void>((resolve) => {
    releaseJobs = resolve;
  });
  await page.route('**/api/v1/jobs?state=active', async (route) => {
    await jobsReady;
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/games.json', import.meta.url), 'utf8')) as {
      jobs: unknown[];
    };
    await route.fulfill({ json: { jobs: fixture.jobs } });
  });
  await page.goto('/all?test');
  const phone = (page.viewportSize()?.width ?? 0) <= 600;
  const tiles = page.locator('.game-tile');
  await expect(tiles).toHaveCount(phone ? 2 : 3);
  await tiles.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toBeFocused();
  const response = page.waitForResponse('**/api/v1/jobs?state=active');
  releaseJobs();
  await response;
  if (phone)
    await expect(page.getByRole('button', { name: '1 job working · Midnight Crumbs 40%' })).toBeVisible({
      timeout: 20_000,
    });
  else await expect(tiles.getByText('Building 40%')).toBeVisible();
  await expect(page.locator('.games-spotlight')).toHaveCount(0);
  await expect(tiles.nth(1)).toBeFocused();
});

test('browses three real game tiles with the keyboard', async ({ page }) => {
  await page.goto('/all?test&spotlight=g_1');

  const tiles = page.locator('.game-tile');
  await expect(tiles).toHaveCount(3, { timeout: 30_000 });
  await expect(tiles.getByText('Building 40%')).toBeVisible();
  const cells = page.getByRole('gridcell');

  await page.getByRole('button', { name: 'Close game' }).click();
  await expect(page.locator('.games-spotlight')).toHaveCount(0);
  const phone = (page.viewportSize()?.width ?? 0) <= 600;
  await expect(tiles).toHaveCount(phone ? 2 : 3);
  const nextId = await cells.nth(1).getAttribute('data-game-id');
  expect(nextId).toBeTruthy();
  await tiles.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tiles.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).searchParams.get('spotlight')).toBe(nextId);

  await page.keyboard.press('Escape');
  await expect.poll(() => page.url()).not.toContain('spotlight');
  // Closing the select view remounts the screen; the library used to re-select
  // the first game once that navigation landed, so assert the dismissed grid.
  await page.waitForTimeout(200);
  expect(page.url()).not.toContain('spotlight');
  await expect(page.locator('.games-spotlight')).toHaveCount(0);
  await expect(tiles).toHaveCount(phone ? 2 : 3);
});

test('opens a game at its position in the phone library', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/all?test');
  const cells = page.locator('.games-grid [role="gridcell"]');
  await expect(cells).toHaveCount(2);
  const order = await cells.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-game-id')));
  const chosen = cells.first();
  const chosenId = await chosen.getAttribute('data-game-id');
  await cells.first().locator('.game-tile').focus();
  await page.keyboard.press('Enter');
  const selected = page.locator(`.games-grid [data-game-id="${chosenId}"]`);
  await expect(selected).toHaveClass(/is-selected/);
  expect(
    await cells.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-game-id'))),
  ).toEqual([expect.any(String), ...order]);
  const boxes = await Promise.all([cells.first().boundingBox(), selected.boundingBox()]);
  expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
  await expect.poll(async () => (await selected.boundingBox())?.y).toBeCloseTo(0, 0);
  await expect(page.getByRole('button', { name: 'Close game' })).toBeFocused();
});

test('aligns the last game with the bottom of the phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/all?test');
  const cells = page.locator('.games-grid [role="gridcell"]');
  await expect(cells).toHaveCount(2);
  await cells.first().locator('.game-tile').focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(cells.last()).toHaveClass(/is-selected/);
  await expect
    .poll(
      async () => {
        const box = await cells.last().boundingBox();
        return box ? Math.abs(box.y + box.height - 844) : Infinity;
      },
      { timeout: 20_000 },
    )
    .toBeLessThan(2);
});

test('keeps the last game aligned when its initial content grows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release!: () => void;
  const responseReady = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/games/*/commands', async (route) => {
    await responseReady;
    await route.fulfill({ json: { commands: [commandFixture({ options: [{ id: 'yes', label: 'Yes' }] })] } });
  });
  await page.goto('/all?test');
  const cells = page.locator('.games-grid [role="gridcell"]');
  await expect(cells).toHaveCount(2);
  await cells.first().locator('.game-tile').focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(cells.last()).toHaveClass(/is-selected/);
  release();
  await expect(cells.last().getByText('Which gate should the courtyard use?')).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      async () => {
        const box = await cells.last().boundingBox();
        return box ? Math.abs(box.y + box.height - 844) : Infinity;
      },
      { timeout: 20_000 },
    )
    .toBeLessThan(4);
});

test('aligns a near-end game with the bottom when its top cannot reach the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/all?test');
  await page.addStyleTag({
    content:
      '.games-floor, .games-screen { padding-bottom: 0 } .games-grid::before { content: ""; height: 900px } .games-grid > :last-child { height: 1px; overflow: hidden } .games-spotlight { height: 250px; overflow: hidden }',
  });
  const cells = page.locator('.games-grid [role="gridcell"]');
  await expect(cells).toHaveCount(2);
  const selectedId = await cells.first().getAttribute('data-game-id');
  await cells.first().locator('.game-tile').focus();
  await page.keyboard.press('Enter');
  const selected = page.locator(`.games-grid [data-game-id="${selectedId}"]`);
  await expect(selected).toHaveClass(/is-selected/);
  await expect
    .poll(
      async () => {
        const box = await selected.boundingBox();
        return box ? Math.abs(box.y + box.height - 844) : Infinity;
      },
      { timeout: 20_000 },
    )
    .toBeLessThan(4);
});

for (const method of ['Escape', 'Back'] as const) {
  test(`stops the opening scroll when the game is closed with ${method}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const original = window.scrollTo.bind(window);
      window.scrollTo = ((options: ScrollToOptions) => {
        const observed = window as unknown as { scrollRequests: string[] };
        observed.scrollRequests ??= [];
        observed.scrollRequests.push(options.behavior ?? 'auto');
        original(options);
      }) as typeof window.scrollTo;
    });
    await page.goto('/all?test');
    const cells = page.locator('.games-grid [role="gridcell"]');
    await expect(cells).toHaveCount(2);
    await cells.first().locator('.game-tile').focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(cells.last()).toHaveClass(/is-selected/);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { scrollRequests?: string[] }).scrollRequests ?? []), {
        timeout: 20_000,
      })
      .toContain('smooth');
    if (method === 'Back') await page.goBack();
    else await page.keyboard.press('Escape');
    await expect(cells.last()).not.toHaveClass(/is-selected/);
    const requests = await page.evaluate(() => (window as unknown as { scrollRequests: string[] }).scrollRequests);
    expect(requests.at(-1), JSON.stringify(requests)).toBe('instant');
  });
}

test('keeps spotlight actions and close control touch sized on a phone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phone layout assertion');
  await page.goto('/all?test&spotlight=g_2');

  const play = page.getByRole('button', { name: 'Play Goblin Cellar' });
  const edit = page.getByRole('button', { name: 'Edit Goblin Cellar' });
  const create = page.getByRole('button', { name: 'New game' });
  const close = page.getByRole('button', { name: 'Close game' });
  await expect(play).toBeEnabled({ timeout: 30_000 });
  await expect(create).toHaveCount(0);

  for (const target of [play, edit]) {
    const box = (await target.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(64);
  }
  // Close matches the standard round buttons (Kevin, 2026-11-17), so it gets the secondary tap size.
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await close.click();
  await expect(create).toBeVisible();

  const plus = create.locator('.plus');
  const icon = plus.locator('svg');
  await expect(icon).toHaveAttribute('viewBox', '0 0 24 24');
  const [buttonStyle, plusStyle] = await Promise.all([
    create.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        borderColor: style.borderTopColor,
        boxShadow: style.boxShadow,
        color: style.color,
        gap: style.columnGap,
      };
    }),
    plus.evaluate((element) => {
      const style = getComputedStyle(element);
      return { backgroundColor: style.backgroundColor, color: style.color };
    }),
  ]);
  expect(buttonStyle).toEqual({
    backgroundColor: 'rgb(255, 191, 50)',
    backgroundImage:
      'linear-gradient(rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.04) 50%, rgba(255, 255, 255, 0) 51%), none',
    borderColor: 'rgba(255, 255, 255, 0.55)',
    boxShadow: 'rgba(255, 255, 255, 0.6) 0px 1px 0px 0px inset, rgb(255, 191, 50) 0px 12px 30px -10px',
    color: 'rgb(29, 27, 22)',
    gap: 'normal',
  });
  expect(plusStyle).toEqual({ backgroundColor: 'rgba(0, 0, 0, 0)', color: buttonStyle.color });

  await expect(create.getByText('New game', { exact: true })).toHaveCount(0);
});

test('orders the library after playing two games', async ({ page }) => {
  const played = new Map<string, string>();
  let sequence = 0;
  const games = ['g_a', 'g_b'].map((id) => ({
    id,
    title: id,
    familyId: 'family',
    ownerId: 'user',
    repo: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  }));
  await page.route('**/api/v1/games', (route) =>
    route.fulfill({
      json: {
        games: games.map((game) => ({ ...game, lastPlayedAt: played.get(game.id) ?? null })),
      },
    }),
  );
  await page.route(/\/api\/v1\/games\/g_[ab]$/, (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    return route.fulfill({ json: games.find((game) => game.id === id) });
  });
  await page.route(/\/api\/v1\/games\/g_[ab]\/play$/, (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!;
    const lastPlayedAt = `2026-11-15T00:00:0${++sequence}.000Z`;
    played.set(id, lastPlayedAt);
    return route.fulfill({ json: { lastPlayedAt } });
  });
  for (const id of ['g_b', 'g_a']) {
    await page.goto(`/g/${id}?mode=play`);
    await expect.poll(() => played.has(id)).toBe(true);
  }
  await page.goto('/all?test');
  if ((page.viewportSize()?.width ?? 0) <= 600) {
    await expect(page.getByRole('button', { name: 'Open g_a' })).toBeVisible();
    await expect(page.locator('.games-grid [data-game-id]').first()).toHaveAttribute('data-game-id', 'g_b');
    return;
  }
  await expect
    .poll(() =>
      page
        .locator('[data-game-id]')
        .evaluateAll((nodes) => nodes.slice(0, 2).map((node) => node.getAttribute('data-game-id'))),
    )
    .toEqual(['g_a', 'g_b']);
});

test('keeps tile badges in the bottom band', async ({ page }) => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/games.json', import.meta.url), 'utf8')) as {
    games: Array<Record<string, unknown>>;
    jobs: Array<Record<string, unknown>>;
  };
  fixture.games.push({ ...fixture.games[2], id: 'g_empty', title: 'Empty game' });
  fixture.games.push({ ...fixture.games[2], id: 'g_featured', slug: 'mossy-leap', title: 'Mossy Leap' });
  fixture.jobs.push({ ...fixture.jobs[0], id: 'j_featured', gameId: 'g_featured' });
  fixture.games[2]!.visibility = 'private';
  fixture.jobs.push({ ...fixture.jobs[0], id: 'j_private', gameId: 'g_3' });
  await page.route('**/api/v1/jobs?state=active', (route) => route.fulfill({ json: { jobs: fixture.jobs } }));
  fixture.games[0]!.logoUrl = 'https://example.test/cover.png';
  fixture.games[2]!.choices = { genre: ['adventure', 'rpg'], vibe: ['cozy', 'creepy'] };
  await page.setViewportSize({ width: 667, height: 375 });
  await page.route('**/api/v1/games', (route) => route.fulfill({ json: { games: fixture.games } }));
  await page.goto('/all?test');
  await expect(page.locator('.game-new-badge').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.game-copy')).toHaveCount(0);
  await expect(page.locator('[data-game-id="g_1"] .game-tile-meta strong')).toBeVisible();
  await expect(page.locator('[data-game-id="g_featured"] .game-building-chip')).toBeVisible();
  for (const size of [
    { width: 667, height: 375 },
    { width: 1440, height: 900 },
    { width: 1180, height: 820 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() => window.scrollTo(0, 0));
    const firstCell = page.locator('[role="gridcell"]').first();
    await expect(firstCell).toBeVisible();
    const firstTile = (await firstCell.boundingBox())!;
    await page.evaluate((distance) => window.scrollTo(0, distance), firstTile.height * 0.18);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const failures: string[] = [];
            const overlaps = (a: DOMRect, b: DOMRect) =>
              a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            const fixed = Array.from(document.querySelectorAll('.studio-logo, .studio-menu-button'))
              .map((element) => element.getBoundingClientRect())
              .filter((rect) => rect.width && rect.height);
            for (const control of document.querySelectorAll(
              '.game-new-badge, .game-building-chip, .home-private-badge',
            )) {
              const cell = control.closest('[role="gridcell"]')!;
              const box = control.getBoundingClientRect();
              const tile = cell.getBoundingClientRect();
              const name = `${cell.getAttribute('data-game-id')} ${control.className}`;
              const threshold = control.matches('.showcase-tile .game-new-badge') ? 0.45 : 0.6;
              const compact = control.closest('.games-floor-home, .games-floor-landscape, .games-floor-desktop');
              const tripleNew =
                control.matches('.game-new-badge') &&
                Boolean(cell.querySelector('.home-private-badge') && cell.querySelector('.game-building-chip'));
              const upperBadge = Boolean(compact && !tripleNew);
              if (
                upperBadge
                  ? box.top < tile.top || box.bottom > tile.top + tile.height * 0.5
                  : box.top < tile.top + tile.height * threshold || box.bottom > tile.bottom
              )
                failures.push(`${name}: outside its badge band`);
              if (fixed.some((rect) => overlaps(rect, box))) failures.push(`${name}: covered by navigation`);
              for (const other of cell.querySelectorAll('.game-new-badge, .game-building-chip, .home-private-badge')) {
                if (other !== control && overlaps(other.getBoundingClientRect(), box))
                  failures.push(`${name}: overlaps another control`);
              }
              const meta = cell.querySelector('.game-tile-meta')?.getBoundingClientRect();
              const logoRect = cell.querySelector('.game-logo')?.getBoundingClientRect();
              const logo = logoRect?.width && logoRect.height ? logoRect : undefined;
              const job = cell.querySelector('.game-building-chip');
              if (meta && !logo && !job && !upperBadge && (meta.top >= box.bottom || meta.bottom <= box.top))
                failures.push(`${name}: not aligned with metadata`);
              for (const item of cell.querySelectorAll(
                '.game-tile-meta strong, .game-tile-meta .game-tag-icons .icon, .showcase-rating',
              )) {
                const rect = item.getBoundingClientRect();
                if (!rect.width || !rect.height) continue;
                if (overlaps(rect, box))
                  failures.push(
                    `${name}: overlaps metadata ${JSON.stringify({ box: box.toJSON(), rect: rect.toJSON(), tile: tile.toJSON() })}`,
                  );
                if (rect.left < tile.left || rect.right > tile.right) failures.push(`${name}: metadata clipped`);
                if (rect.top < tile.top + tile.height * 0.18) failures.push(`${name}: metadata in navigation zone`);
              }
              if (logo && overlaps(logo, box))
                failures.push(
                  `${name}: control overlaps logo ${JSON.stringify({ box: box.toJSON(), logo: logo.toJSON(), tile: tile.toJSON() })}`,
                );
              if (logo && meta && overlaps(logo, meta))
                failures.push(
                  `${name}: metadata overlaps logo ${JSON.stringify({ meta: meta.toJSON(), logo: logo.toJSON(), tile: tile.toJSON() })}`,
                );
            }
            return failures;
          }),
        { message: JSON.stringify(size), timeout: 5000 },
      )
      .toEqual([]);
  }
});
