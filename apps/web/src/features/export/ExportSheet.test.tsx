import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ExportCompat } from '@ogm/contracts/handheld';
import { afterEach, expect, it, vi } from 'vitest';

import { ExportSheet } from './ExportSheet';

const buildId = 'build_01BX5ZZKBKACTAV9WEVGEMMVRZ';
const allowed = { allowed: true, blockers: [] };
const compat: ExportCompat = {
  target: 'miyoo-mini',
  buildId,
  compatible: true,
  canShare: true,
  firmwares: ['spruce', 'minui'],
  defaultFirmware: 'spruce',
  checks: [
    { key: 'kind', ok: true },
    { key: 'size', ok: true, bytes: 1024 },
    { key: 'rights', ok: true, modes: { personal: allowed, shareable: allowed } },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('omits the Deck suggestion when the game requires an unsupported capability', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        ...compat,
        compatible: false,
        canShare: false,
        checks: [{ key: 'kind', ok: false, reason: 'Requires keyboard' }],
      }),
    ),
  );
  render(<ExportSheet gameId="game" buildId={buildId} isOwner requires3d={false} isGbaRom={false} onBack={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Miyoo Mini Flip' }));
  expect(await screen.findByText('Requires keyboard')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Steam Deck' })).toBeNull();
});

it('retries a rate-limited export with the selected mode and card system', async () => {
  const fetch = vi
    .fn()
    .mockImplementationOnce(async () => Response.json(compat))
    .mockImplementation(async () => Response.json({ error: 'rate_limited' }, { status: 429 }));
  vi.stubGlobal('fetch', fetch);
  render(<ExportSheet gameId="game" buildId={buildId} isOwner requires3d={false} isGbaRom={false} onBack={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Miyoo Mini Flip' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Shareable' }));
  fireEvent.click(screen.getByRole('button', { name: 'Card system: spruceOS' }));
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Card system options' })).getByRole('button', { name: 'MinUI' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await screen.findByRole('alert');

  const archiveRequest = expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ target: 'miyoo-mini', mode: 'shareable', firmware: 'minui' }),
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch).toHaveBeenNthCalledWith(2, '/api/v1/games/game/exports', archiveRequest);
  expect(fetch).toHaveBeenNthCalledWith(3, '/api/v1/games/game/exports', archiveRequest);
});
