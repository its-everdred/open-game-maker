import { readFileSync } from 'node:fs';

import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type { DesignDoc, GameManifest } from '@ogm/contracts/browser';
import type { ExportBlocker, ExportCompat, ExportRequest, ExportResponse } from '@ogm/contracts/handheld';

import { installAuthRoutes } from './fixtures/auth-routes';
import { buildId, installGameApi } from './support/mock-game-api';

const gameId = 'g_01BX5ZZKBKACTAV9WEVGEMMVRZ';
const exportId = 'ex_01BX5ZZKBKACTAV9WEVGEMMVRZ';
const gamePath = `/api/v1/games/${gameId}`;
const downloadPath = `${gamePath}/exports/${exportId}/download`;
const fixtureDesign = new URL('./fixtures/bridge-game/design/design.json', import.meta.url);
const fixtureManifest = new URL('./fixtures/bridge-game/manifest.json', import.meta.url);
const bytes = 1_887_437;
const limit = 24 * 1024 * 1024;
const hardLimit = 30 * 1024 * 1024;
const personal = { allowed: true, blockers: [] };
const blockers: ExportBlocker[] = [
  { kind: 'rights', pack: 'Pixel Dungeon Tiles', license: 'Store licence', reason: 'No redistribution' },
  { kind: 'rights', pack: 'Retro Battle Music', license: 'CC BY-NC 4.0', reason: 'No commercial use' },
];

type Replies = {
  published?: boolean | 'legacy';
  owner?: boolean;
  qa?: boolean;
  manifest?: Partial<GameManifest>;
  compatGate?: Promise<void>;
  compat?: ExportCompat;
  createErrors?: Array<{ status: number; body: object }>;
};

function compatibility({
  owner = true,
  personalAllowed = true,
  shareableAllowed = true,
  size = bytes,
}: { owner?: boolean; personalAllowed?: boolean; shareableAllowed?: boolean; size?: number } = {}): ExportCompat {
  const fits = size <= hardLimit;
  return {
    target: 'miyoo-mini',
    buildId,
    compatible: fits && (personalAllowed || (owner && shareableAllowed)),
    canShare: owner && fits && shareableAllowed,
    defaultFirmware: 'spruce',
    firmwares: ['spruce', 'onion', 'minui', 'allium'],
    checks: [
      { key: 'kind', ok: true },
      { key: 'size', ok: fits, bytes: size, limit },
      {
        key: 'rights',
        ok: personalAllowed && shareableAllowed,
        modes: {
          personal: personalAllowed ? personal : { allowed: false, blockers },
          shareable: shareableAllowed ? personal : { allowed: false, blockers },
        },
      },
    ],
  };
}

function exported(request: ExportRequest): ExportResponse {
  const time = Date.now();
  return {
    ...request,
    gameId,
    exportId,
    buildId,
    playerVersion: '1.0.0',
    url: downloadPath,
    fileName: `dot-chase-1.4.0-${request.firmware}-${request.mode}.zip`,
    sha256: '1'.repeat(64),
    sizeBytes: bytes,
    includesPairing: request.mode === 'personal',
    reused: false,
    createdAt: new Date(time).toISOString(),
    expiresAt: new Date(time + 60_000).toISOString(),
  };
}

async function openMore(
  page: Page,
  {
    published = true,
    owner = true,
    qa = false,
    manifest,
    compat = compatibility({ owner }),
    compatGate,
    createErrors = [],
  }: Replies = {},
) {
  const doc = JSON.parse(readFileSync(fixtureDesign, 'utf8')) as DesignDoc;
  await installAuthRoutes(page, { signedIn: true });
  await installGameApi(page, doc, 'Dot Chase', gameId);
  if (published === true) {
    await page.route(`**${gamePath}/published`, (route) => route.fulfill({ json: { buildId } }));
  }
  await page.route(`**${gamePath}`, (route) =>
    route.fulfill({
      json: {
        id: gameId,
        title: 'Dot Chase',
        ownerId: owner ? 'u1' : 'someone-else',
        canEdit: owner,
        ...(published ? { exportBuildId: buildId } : {}),
      },
    }),
  );
  if (!owner) {
    await page.route(`**${gamePath}/builds/${buildId}/design`, (route) =>
      route.fulfill({ json: { rev: 4, buildId, doc } }),
    );
  }
  if (manifest) {
    const base = JSON.parse(readFileSync(fixtureManifest, 'utf8')) as GameManifest;
    await page.route(
      (url) => /^\/[dg]\/.*\/manifest\.json$/u.test(url.pathname),
      (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { ...base, ...manifest } }),
    );
  }

  const checks: string[] = [];
  const requests: ExportRequest[] = [];
  await page.route(`**${gamePath}/exports/compat?*`, async (route) => {
    checks.push(new URL(route.request().url()).searchParams.get('target') ?? '');
    await compatGate;
    await route.fulfill({ json: compat });
  });
  await page.route(`**${gamePath}/exports`, async (route) => {
    const request = route.request().postDataJSON() as ExportRequest;
    requests.push(request);
    const error = createErrors[requests.length - 1];
    if (error) return route.fulfill({ status: error.status, json: error.body });

    await route.fulfill({ status: 201, json: exported(request) });
  });
  await page.route(`**${downloadPath}`, async (route) => {
    const request = requests[requests.length - 1];
    if (!request) return route.abort();
    // The empty ZIP's end-of-central-directory record is enough for the real browser download.
    return route.fulfill({
      contentType: 'application/zip',
      headers: { 'content-disposition': `attachment; filename="${exported(request).fileName}"` },
      body: Buffer.from('504b0506000000000000000000000000000000000000', 'hex'),
    });
  });

  await page.goto(`/g/${gameId}${qa ? '?test' : ''}`);
  await expect(page.locator('.platform-hud')).toBeAttached();
  const orb = page.getByRole('button', { name: 'Menu', exact: true });
  const moreButton = page
    .getByRole('dialog', { name: /^(Paused|Game menu)$/ })
    .getByRole('button', { name: 'More', exact: true });
  await expect(orb.or(moreButton).first()).toBeVisible();
  if (!(await moreButton.isVisible())) await orb.click();
  await moreButton.click();
  return { more: page.getByRole('dialog', { name: 'More' }), checks, requests };
}

async function openPicker(page: Page) {
  await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: 'Download', exact: true }).click();
  return page.getByRole('dialog', { name: 'Play on a handheld' });
}

async function chooseMini(page: Page) {
  const sheet = await openPicker(page);
  await sheet.getByRole('button', { name: 'Miyoo Mini Flip' }).click();
  return sheet;
}

function downloadButton(page: Page) {
  return page
    .getByRole('dialog', { name: 'Play on a handheld' })
    .getByRole('button', { name: 'Download', exact: true });
}

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

test.use({ colorScheme: 'dark', serviceWorkers: 'block' });

const captureViewports = [
  { name: '390x844', width: 390, height: 844, project: 'phone' },
  { name: '844x390', width: 844, height: 390, project: 'phone' },
  { name: '1440x900', width: 1440, height: 900, project: 'desktop' },
];

for (const { name, width, height, project } of captureViewports) {
  test(`starts a personal ZIP with one tap after the device pick at ${name}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== project, 'the viewport belongs to its named device project');
    await page.setViewportSize({ width, height });
    let showChecks!: () => void;
    const compatGate = new Promise<void>((resolve) => {
      showChecks = resolve;
    });
    const { checks, requests } = await openMore(page, { compatGate });
    await attachScreenshot(page, testInfo, `ExportMore-${name}`);
    const sheet = await openPicker(page);
    for (const device of ['Steam Deck', 'Android handheld', 'Other handhelds']) {
      const tile = sheet.getByRole('button', { name: new RegExp(device) });
      await expect(tile).toHaveAttribute('aria-disabled', 'true');
      await expect(tile).toContainText('Soon');
    }
    await attachScreenshot(page, testInfo, `ExportDevice-${name}`);
    await sheet.getByRole('button', { name: 'Miyoo Mini Flip' }).click();
    try {
      await expect(sheet.getByText('Checking the game')).toBeVisible();
      await attachScreenshot(page, testInfo, `ExportChecking-${name}`);
    } finally {
      showChecks();
    }
    await expect(downloadButton(page)).toBeEnabled();
    const header = await sheet.getByRole('heading', { name: 'Play on a handheld' }).boundingBox();
    const checksBox = await sheet.getByRole('list', { name: 'Checks' }).boundingBox();
    expect(header && checksBox && header.y + header.height <= checksBox.y).toBe(true);
    await attachScreenshot(page, testInfo, `ExportCheck-${name}`);

    const received = page.waitForEvent('download');
    await downloadButton(page).click();
    expect((await received).suggestedFilename()).toBe('dot-chase-1.4.0-spruce-personal.zip');
    expect(requests).toEqual([{ target: 'miyoo-mini', mode: 'personal', firmware: 'spruce' }]);
    expect(checks).toEqual(['miyoo-mini']);
    for (const step of ['Unzip to the card', 'Card into the Flip', 'Open Apps → OGM']) {
      await expect(sheet.getByText(step, { exact: true })).toBeVisible();
    }
    await expect(sheet.locator('img')).toHaveCount(3);
    await expect(sheet.getByText('Pairs to you')).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Download again' })).toHaveAttribute('href', downloadPath);
    await attachScreenshot(page, testInfo, `ExportDone-${name}`);
    await sheet.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(sheet).toBeHidden();
  });
}

test('only offers Download on a published game outside a QA launch', async ({ page }) => {
  const { more } = await openMore(page, { published: false });
  await expect(more.getByRole('button', { name: 'Credits' })).toBeVisible();
  await expect(more.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
  await openMore(page, { published: 'legacy' });
  await expect(more.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  await openMore(page, { qa: true });
  await expect(more.getByRole('button', { name: 'Credits' })).toBeVisible();
  await expect(more.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
});

test('explains 3D incompatibility and offers Steam Deck for later', async ({ page }, testInfo) => {
  await openMore(page, {
    manifest: { dimension: '3d' },
    compat: {
      ...compatibility(),
      compatible: false,
      canShare: false,
      checks: [{ key: 'kind', ok: false, reason: 'No published Mini package' }],
    },
  });
  const sheet = await chooseMini(page);
  await expect(sheet.getByText('Needs 3D graphics')).toBeVisible();
  const deck = sheet.getByRole('button', { name: /Steam Deck/ });
  await expect(deck).toHaveAttribute('aria-disabled', 'true');
  await expect(deck).toContainText('Soon');
  await expect(downloadButton(page)).toHaveCount(0);
  await attachScreenshot(page, testInfo, `ExportIncompatible-${testInfo.project.name}`);
  await sheet.getByRole('button', { name: 'Pick another device' }).click();
  await expect(sheet.getByRole('button', { name: 'Miyoo Mini Flip' })).toBeVisible();
});

test('lists the blocked packs and lets the owner switch back to personal', async ({ page }, testInfo) => {
  const { checks, requests } = await openMore(page, { compat: compatibility({ shareableAllowed: false }) });
  const sheet = await chooseMini(page);
  await sheet.getByRole('button', { name: 'Shareable', exact: true }).click();
  for (const blocker of blockers) {
    await expect(sheet.getByText(blocker.pack!, { exact: true })).toBeVisible();
    await expect(sheet.getByText(new RegExp(blocker.license!))).toBeVisible();
  }
  await expect(downloadButton(page)).toHaveCount(0);
  await attachScreenshot(page, testInfo, `ExportBlocked-${testInfo.project.name}`);
  await sheet.getByRole('button', { name: 'Use For my devices' }).click();
  await expect(downloadButton(page)).toBeEnabled();
  expect(checks).toEqual(['miyoo-mini']);
  expect(requests).toEqual([]);
});

test('keeps the archive unavailable when both modes are blocked', async ({ page }) => {
  await openMore(page, { compat: compatibility({ personalAllowed: false, shareableAllowed: false }) });
  const sheet = await chooseMini(page);
  await expect(sheet.getByText('Pixel Dungeon Tiles')).toBeVisible();
  await expect(downloadButton(page)).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Use For my devices' })).toHaveCount(0);
});

test('lets a player download for their own devices only', async ({ page }) => {
  await openMore(page, { owner: false });
  const sheet = await chooseMini(page);
  await expect(sheet.getByRole('button', { name: /^Shareable/ })).toBeDisabled();
  await expect(downloadButton(page)).toBeEnabled();
});

test('explains an oversized package without offering a download', async ({ page }) => {
  await openMore(page, { compat: compatibility({ size: 32 * 1024 * 1024 }) });
  const sheet = await chooseMini(page);
  await expect(sheet.getByText(/32(?:\.\d+)? MB of 24(?:\.\d+)? MB/)).toBeVisible();
  await expect(downloadButton(page)).toHaveCount(0);
});

test('uses structured blockers returned when rights change during export', async ({ page }) => {
  await openMore(page, {
    createErrors: [
      { status: 409, body: { error: 'export_blocked', message: 'Export blocked', details: { blockers } } },
    ],
  });
  const sheet = await chooseMini(page);
  await downloadButton(page).click();
  await expect(sheet.getByText('Retro Battle Music')).toBeVisible();
  await expect(downloadButton(page)).toHaveCount(0);
});

test('retries a failed export or opens the existing report composer', async ({ page }) => {
  const error = { status: 503, body: { error: 'player_unavailable' } };
  const { requests } = await openMore(page, { createErrors: [error, error] });
  const sheet = await chooseMini(page);
  await downloadButton(page).click();
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet.getByRole('button', { name: 'Report a problem' })).toBeVisible();
  expect(requests).toEqual([
    { target: 'miyoo-mini', mode: 'personal', firmware: 'spruce' },
    { target: 'miyoo-mini', mode: 'personal', firmware: 'spruce' },
  ]);
  await sheet.getByRole('button', { name: 'Report a problem' }).click();
  await expect(
    page.getByRole('dialog', { name: 'File a bug' }).getByRole('textbox', { name: 'Describe the issue' }),
  ).toBeVisible();
});

test('downloads a shareable ZIP for the selected card system', async ({ page }) => {
  const { requests } = await openMore(page);
  const sheet = await chooseMini(page);
  await sheet.getByRole('button', { name: 'Shareable', exact: true }).click();
  await sheet.getByRole('button', { name: 'Card system: spruceOS' }).click();
  await sheet.getByRole('group', { name: 'Card system options' }).getByRole('button', { name: 'MinUI' }).click();
  const received = page.waitForEvent('download');
  await downloadButton(page).click();
  expect((await received).suggestedFilename()).toBe('dot-chase-1.4.0-minui-shareable.zip');
  expect(requests).toEqual([{ target: 'miyoo-mini', mode: 'shareable', firmware: 'minui' }]);
  await expect(sheet.getByText('Open Tools → OGM', { exact: true })).toBeVisible();
  await expect(sheet.getByText('Pairs to you')).toHaveCount(0);
});

type PadTestWindow = typeof window & { pressExportPad(index: number): Promise<void> };

test('moves across device tiles with a controller and returns one step with B', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false }));
    const pad = { index: 0, id: 'Export test pad', mapping: 'standard', connected: true, axes: [0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    const poll = () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    (window as PadTestWindow).pressExportPad = async (index) => {
      buttons[index] = { value: 1, pressed: true };
      await poll();
      buttons[index] = { value: 0, pressed: false };
      await poll();
    };
  });
  const press = (index: number) => page.evaluate((button) => (window as PadTestWindow).pressExportPad(button), index);
  const { checks } = await openMore(page);
  const sheet = await openPicker(page);
  const mini = sheet.getByRole('button', { name: 'Miyoo Mini Flip' });
  await expect(mini).toBeFocused();
  await press(15);
  await expect(sheet.getByRole('button', { name: /Steam Deck/ })).toBeFocused();
  await press(0);
  await expect(mini).toBeVisible();
  expect(checks).toEqual([]);
  await press(14);
  await expect(mini).toBeFocused();
  await press(0);
  await expect(downloadButton(page)).toBeEnabled();
  await press(1);
  await expect(mini).toBeFocused();
});
