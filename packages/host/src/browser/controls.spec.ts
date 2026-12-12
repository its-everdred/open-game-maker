import { expect, test, type Frame, type Page } from '@playwright/test';

// Kevin's iPhone (#1298): the controls covered Dusk Helm's loading screen and the PLAY plaque on its title.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const controls = '[data-stick], [data-action]';

async function openPointerFixture(page: Page, query = '') {
  await page.goto(`/?template=pointer${query}`);
  await expect(page.getByRole('group', { name: 'Game pointer', exact: true })).toBeVisible();
  return page.frames().find((candidate) => candidate.url().includes('/pointer-game/'))!;
}

const pointerStats = (frame: Frame) => frame.evaluate(() => window.__pointerGame.stats);

async function injectPointerPad(page: Page) {
  await page.addInitScript(() => {
    window.__pointerPad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [
        {
          ...window.__pointerPad,
          index: 0,
          id: 'pointer fixture',
          mapping: 'standard',
          timestamp: performance.now(),
        },
      ],
    });
  });
}

async function pressPointerPad(page: Page, frame: Frame, index: number, pressed: boolean) {
  const update = ({ index, pressed }: { index: number; pressed: boolean }) => {
    Object.assign(window.__pointerPad.buttons[index]!, { pressed, value: Number(pressed) });
  };
  await page.evaluate(update, { index, pressed });
  await frame.evaluate(update, { index, pressed });
}

function verifyExclusivePointer(stats: Awaited<ReturnType<typeof pointerStats>>) {
  const clicks = stats.dom.filter(({ type, button }) => type === 'mousedown' && button === 0).length;
  if (clicks !== 1 || stats.nativeActions !== 0 || stats.nativePauses !== 0) {
    throw new Error(
      `Expected one host click and no native readers, got ${clicks}/${stats.nativeActions}/${stats.nativePauses}`,
    );
  }
}

test.describe('pointer fixture desktop', () => {
  test.use({ viewport: { width: 1000, height: 600 }, isMobile: false, hasTouch: false });

  test('maps a captured mouse drag and supports keyboard, wheel and Escape', async ({ page }) => {
    const frame = await openPointerFixture(page, '&fit=1&preview=1');
    const surface = page.getByRole('group', { name: 'Game pointer', exact: true });
    await surface.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      for (const fraction of [0.1, 0.2, 0.3]) {
        element.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerType: 'mouse',
            pointerId: 1,
            clientX: left + width * fraction,
            clientY: top + height * 0.25,
          }),
        );
      }
    });
    await expect
      .poll(async () =>
        (await pointerStats(frame)).samples.filter(({ kind }) => kind === 'move').map(({ position }) => position),
      )
      .toEqual([{ x: 0.3, y: 0.25 }]);
    await page.mouse.move(500, 300);
    await page.mouse.down();
    await page.mouse.move(1200, 580, { steps: 3 });
    await page.mouse.up();
    await expect
      .poll(async () => (await pointerStats(frame)).samples.filter(({ kind }) => kind === 'up').length)
      .toBe(1);
    const drag = (await pointerStats(frame)).samples;
    expect(drag.find(({ kind }) => kind === 'down')).toMatchObject({
      position: { x: 0.5, y: 0.5 },
      button: 0,
      buttons: 1,
    });
    expect(drag.find(({ kind }) => kind === 'up')).toMatchObject({ position: { x: 1, y: 1 }, button: 0, buttons: 0 });
    expect(drag.filter(({ kind }) => kind === 'down')).toHaveLength(1);
    expect(drag.some(({ kind, buttons }) => kind === 'move' && buttons === 1)).toBe(true);
    await page.mouse.move(600, 280);
    await page.mouse.wheel(0, -20);
    await surface.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('KeyQ');
    await expect
      .poll(async () => (await pointerStats(frame)).samples.filter(({ kind }) => kind === 'zoom').length)
      .toBe(1);
    await expect
      .poll(
        async () =>
          (await pointerStats(frame)).dom.filter(({ type, button }) => type === 'mousedown' && button === 2).length,
      )
      .toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-pressed', 'true');
    await expect(surface).toBeHidden();
    await expect.poll(async () => (await pointerStats(frame)).pauses).toBe(1);
    expect((await pointerStats(frame)).nativePauses).toBe(0);
  });
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 820, height: 1180 },
]) {
  test(`pointer fixture touch and safe controls at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const frame = await openPointerFixture(page);
    const pointer = page.getByRole('group', { name: 'Game pointer', exact: true });
    const names = ['Click', 'Right-click', 'Drag', 'Zoom in', 'Zoom out'];
    for (const name of names) {
      const region = await page.getByRole('button', { name, exact: true }).boundingBox();
      expect(region).not.toBeNull();
      expect(region!.width).toBeGreaterThanOrEqual(44);
      expect(region!.height).toBeGreaterThanOrEqual(44);
      expect(region!.x).toBeGreaterThanOrEqual(0);
      expect(region!.x + region!.width).toBeLessThanOrEqual(viewport.width);
      expect(region!.y + region!.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.getByRole('button', { name: 'Click', exact: true }).tap();
    await page.getByRole('button', { name: 'Right-click', exact: true }).tap();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
    await page.getByRole('button', { name: 'Drag', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Drag', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const point = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: 40, clientY: 140 };
    await pointer.dispatchEvent('pointerdown', point);
    await pointer.dispatchEvent('pointermove', { ...point, clientX: 70, clientY: 160 });
    await pointer.dispatchEvent('pointerup', { ...point, clientX: 70, clientY: 160 });
    await frame.evaluate(() => window.__pointerGame.hide());
    await expect(pointer).toBeHidden();
    await expect
      .poll(async () => (await pointerStats(frame)).samples.filter(({ kind }) => kind === 'cancel').length)
      .toBe(1);
    const samples = (await pointerStats(frame)).samples;
    expect(samples.some(({ kind, button }) => kind === 'down' && button === 2)).toBe(true);
    expect(samples.some(({ kind, buttons }) => kind === 'move' && buttons === 1)).toBe(true);
    expect(samples.filter(({ kind }) => kind === 'zoom')).toHaveLength(1);
  });
}

test('pointer fixture gamepad yields one engine click, cancel, and host pause', async ({ page }) => {
  await injectPointerPad(page);
  const frame = await openPointerFixture(page, '&preview=1');
  await page.evaluate(() => {
    window.__pointerPad.axes[0] = 0.7;
  });
  await expect(page.getByLabel('Gamepad pointer controls')).toBeVisible();
  await pressPointerPad(page, frame, 0, true);
  await expect
    .poll(async () => (await pointerStats(frame)).dom.filter(({ type }) => type === 'mousedown').length)
    .toBe(1);
  await page.evaluate(() => {
    window.__pointerPad.connected = false;
  });
  await expect
    .poll(async () => (await pointerStats(frame)).samples.filter(({ kind }) => kind === 'cancel').length)
    .toBe(1);
  await pressPointerPad(page, frame, 0, false);
  await page.evaluate(() => {
    window.__pointerPad.axes[0] = 0;
    window.__pointerPad.connected = true;
  });
  await pressPointerPad(page, frame, 9, true);
  await expect.poll(async () => (await pointerStats(frame)).pauses).toBe(1);
  verifyExclusivePointer(await pointerStats(frame));
});

test('pointer fixture conformance rejects a deliberately unsuppressed native reader', async ({ page }) => {
  await injectPointerPad(page);
  const frame = await openPointerFixture(page, '&nosuppress=1');
  await pressPointerPad(page, frame, 0, true);
  await expect.poll(async () => (await pointerStats(frame)).nativeActions).toBe(1);
  await expect
    .poll(async () => (await pointerStats(frame)).dom.filter(({ type }) => type === 'mousedown').length)
    .toBe(1);
  const stats = await pointerStats(frame);
  expect(() => verifyExclusivePointer(stats)).toThrow(/no native readers/);
});

async function open(page: Page, query: string) {
  await page.goto(`/?template=menu&${query}`);
  const game = page.frameLocator('iframe[title="Game"]');
  await expect(game.locator('#play')).toBeVisible();
  const frame = page.frames().find((candidate) => candidate.url().includes('/g/menu-game/'))!;
  return { game, frame };
}

test('no controls cover the game while it loads, and they appear with its first frame', async ({ page }) => {
  const { frame } = await open(page, 'hold=1');
  await expect.poll(() => page.evaluate(() => window.__host.ready.length)).toBe(1);
  await expect(page.locator(controls).first()).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('loading.png') });
  await frame.evaluate(() => window.__drawFirstFrame());
  await expect(page.locator('[data-stick="move"]')).toBeVisible();
});

test('a title that asks for none shows no controls, and play shows them all', async ({ page }) => {
  const { game, frame } = await open(page, 'controls=none');
  /* Past loading, so the controls are hidden by the title's layout and not by the loading hold. */
  await expect.poll(() => page.evaluate(() => window.__host.loads.includes('load.frame'))).toBe(true);
  await expect(page.locator(controls)).toHaveCount(4);
  for (const control of await page.locator(controls).all()) await expect(control).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('title.png') });
  await game.locator('#play').tap();
  await expect.poll(() => frame.evaluate(() => window.__started)).toBe(true);
  for (const selector of ['[data-stick="move"]', '[data-action="attack"]', '[data-action="block"]']) {
    await expect(page.locator(selector)).toBeVisible();
  }
  await page.screenshot({ path: test.info().outputPath('gameplay.png') });
});

test('a menu layout keeps the stick, A and B and hides the rest', async ({ page }) => {
  await open(page, 'controls=menu');
  await expect(page.locator('[data-stick="move"]')).toBeVisible();
  await expect(page.locator('[data-action="attack"]')).toBeVisible();
  await expect(page.locator('[data-action="charge"]')).toBeVisible();
  await expect(page.locator('[data-action="block"]')).toBeHidden();
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`declared D-pad and three actions fit without overlap at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page, 'controls=gameplay');
    // The fixture omits the viewport meta tag supplied by the real shell.
    await page.evaluate(() => {
      const meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1';
      document.head.append(meta);
    });
    await expect.poll(() => page.evaluate(() => window.__host.ready.length)).toBe(1);
    await page.evaluate(() => {
      const overlay = window.__host.frame.overlay;
      overlay.setInputs(
        {
          actions: { move: 'stick', attack: 'button', block: 'button', run: 'button' },
          controls: {
            gameplay: {
              layout: 'dpad',
              stick: 'move',
              buttons: [
                { action: 'attack', icon: 'attack', label: 'Attack', behavior: 'tap' },
                { action: 'block', icon: 'block', label: 'Block', behavior: 'hold' },
                { action: 'run', icon: 'run', label: 'Run', behavior: 'hold' },
              ],
            },
          },
        },
        'stick',
      );
      overlay.setLayout('gameplay');
    });
    const elements = page.locator('[data-ogm-dpad] [data-direction], [data-action]');
    await expect(elements).toHaveCount(7);
    const boxes = await elements.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        };
      }),
    );
    for (const [index, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(viewport.width);
      expect(box.bottom).toBeLessThanOrEqual(viewport.height);
      for (const other of boxes.slice(index + 1)) {
        expect(
          box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top,
        ).toBe(true);
      }
    }
  });
}

/* Kevin (#1542): a thumb anywhere in the lower-left anchors the stick there; at rest it is barely visible. */
test('a thumb anywhere in the lower-left re-centres the stick under it, and release puts it back', async ({ page }) => {
  await open(page, 'controls=gameplay');
  // The fixture omits the viewport meta tag supplied by the real shell.
  await page.evaluate(() => {
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1';
    document.head.append(meta);
  });
  const stick = page.locator('[data-stick="move"]');
  await expect(stick).toBeVisible();
  const zone = (await page.locator('[data-ogm-stick-zone="move"]').boundingBox())!;
  expect(zone).toMatchObject({ x: 0, width: 195, height: 422 });
  const centre = async () => {
    const box = (await stick.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const rest = await centre();
  await expect(stick).toHaveCSS('opacity', '0.2');
  await page.screenshot({ path: test.info().outputPath('rest.png') });

  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] });
  /* Well away from the stick's resting spot, still inside the zone. */
  const thumb = { x: 150, y: 520 };
  await touch('touchStart', thumb.x, thumb.y);
  await expect(stick).toHaveCSS('opacity', '1');
  const anchored = await centre();
  expect(Math.abs(anchored.x - thumb.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(anchored.y - thumb.y)).toBeLessThanOrEqual(1);
  await touch('touchMove', thumb.x + 40, thumb.y - 10);
  const nub = await stick.locator('span').boundingBox();
  expect(nub!.x + nub!.width / 2 - thumb.x).toBeGreaterThan(30);
  await page.screenshot({ path: test.info().outputPath('active.png') });

  await touch('touchEnd');
  await expect(stick).toHaveCSS('opacity', '0.2');
  expect(await centre()).toEqual(rest);
});

/* On a phone the left thumb steers while the right thumb holds a button; neither may take the other's touch. */
test('a button held by the other thumb leaves the floating stick steering', async ({ page }) => {
  await open(page, 'controls=gameplay');
  // The fixture omits the viewport meta tag supplied by the real shell.
  await page.evaluate(() => {
    const meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1';
    document.head.append(meta);
  });
  const stick = page.locator('[data-stick="move"]');
  await expect(stick).toBeVisible();
  const attack = (await page.locator('[data-action="attack"]').boundingBox())!;
  const button = { x: attack.x + attack.width / 2, y: attack.y + attack.height / 2, id: 2 };
  const cdp = await page.context().newCDPSession(page);
  const touches = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number; id: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touches('touchStart', [{ x: 150, y: 520, id: 1 }]);
  await touches('touchStart', [{ x: 150, y: 520, id: 1 }, button]);
  await touches('touchMove', [{ x: 190, y: 520, id: 1 }, button]);
  await expect(stick).toHaveCSS('opacity', '1');
  const nub = (await stick.locator('span').boundingBox())!;
  expect(nub.x + nub.width / 2 - 150).toBeGreaterThan(30);
  await touches('touchEnd', [{ x: 190, y: 520, id: 1 }]);
  await touches('touchEnd', []);
  await expect(stick).toHaveCSS('opacity', '0.2');
});

/* Kevin, 2026-12-10 (open-games #1730): a heart and a flame button at the mid left and mid right of the HUD (#2395). */
for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  for (const hand of ['right', 'left'] as const) {
    test(`heart and flame stand mid-edge clear of the sticks, their zones and Block at ${viewport.width}x${viewport.height}, ${hand} hand`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await open(page, 'controls=gameplay');
      // The fixture omits the viewport meta tag supplied by the real shell.
      await page.evaluate(() => {
        const meta = document.createElement('meta');
        meta.name = 'viewport';
        meta.content = 'width=device-width, initial-scale=1';
        document.head.append(meta);
      });
      await expect.poll(() => page.evaluate(() => window.__host.ready.length)).toBe(1);
      await page.evaluate((side) => {
        const overlay = window.__host.frame.overlay;
        overlay.setInputs(
          {
            actions: { move: 'stick', aim: 'stick', attack: 'button', block: 'button', heal: 'button', fire: 'button' },
            controls: {
              gameplay: {
                layout: 'two-stick',
                stick: 'move',
                secondStick: 'aim',
                secondStickMode: 'floating',
                secondStickTap: 'attack',
                buttons: [
                  { action: 'attack', icon: 'attack', label: 'Attack', behavior: 'tap' },
                  { action: 'block', icon: 'block', label: 'Block', behavior: 'hold', position: 'bottom-center' },
                  { action: 'heal', icon: 'heart', label: 'Health potion', behavior: 'tap', position: 'mid-left' },
                  { action: 'fire', icon: 'flame', label: 'Fire potion', behavior: 'tap', position: 'mid-right' },
                ],
              },
            },
          },
          'two-stick',
        );
        overlay.setTouchSide(side);
        overlay.setLayout('gameplay');
        overlay.setBadges({ heal: 2, fire: 0 });
      }, hand);
      const box = async (selector: string) => {
        const rect = (await page.locator(selector).boundingBox())!;
        return { left: rect.x, top: rect.y, right: rect.x + rect.width, bottom: rect.y + rect.height };
      };
      type Box = Awaited<ReturnType<typeof box>>;
      const apart = (a: Box, b: Box) =>
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      const heart = await box('[data-action="heal"]');
      const flame = await box('[data-action="fire"]');
      const [heartSide, flameSide] = hand === 'right' ? ['left', 'right'] : ['right', 'left'];
      for (const [mid, side] of [
        [heart, heartSide],
        [flame, flameSide],
      ] as const) {
        expect(mid.right - mid.left).toBeCloseTo(56, 1);
        expect(side === 'left' ? mid.left : viewport.width - mid.right).toBeCloseTo(24, 1);
        /* About halfway up, inside the screen. */
        expect(mid.top).toBeGreaterThanOrEqual(0);
        expect(mid.bottom).toBeLessThanOrEqual(viewport.height);
        expect(Math.abs((mid.top + mid.bottom) / 2 - viewport.height / 2)).toBeLessThanOrEqual(56);
        for (const zone of ['move', 'aim']) expect(apart(mid, await box(`[data-ogm-stick-zone="${zone}"]`))).toBe(true);
      }
      expect(heart.top).toBeCloseTo(flame.top, 1);
      const others = [
        await box('[data-stick="move"]'),
        await box('[data-stick="aim"]'),
        await box('[data-action="attack"]'),
        await box('[data-action="block"]'),
      ];
      for (const other of others) {
        expect(apart(heart, other)).toBe(true);
        expect(apart(flame, other)).toBe(true);
      }
      await expect(page.locator('[data-action="fire"]')).toHaveCSS('opacity', '0.4');
      await expect(page.locator('[data-action="heal"] [data-badge]')).toHaveText('2');
      await page.screenshot({ path: test.info().outputPath(`mid-${viewport.width}x${viewport.height}-${hand}.png`) });
    });
  }
}
