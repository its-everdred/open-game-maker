import { expect, it } from 'vitest';
import type { Page } from 'playwright';
import { gameFrame } from '../src/browser.js';

it('locates the authenticated opaque game frame in the app shell', async () => {
  const app = { url: () => 'https://app.example.test/g/game' };
  const game = { url: () => 'https://games.example.test/frame-bootstrap/game/build/index.html' };
  const page = { frames: () => [app, game] } as unknown as Page;
  expect(await gameFrame(page, 'https://app.example.test', 10)).toBe(game);
});

it('locates a legacy opaque game frame for hosted checks only', async () => {
  const app = { url: () => 'https://app.example.test/g/game' };
  const game = { url: () => `https://games.example.test/d/game/build/${'x'.repeat(43)}/index.html` };
  const page = {
    frames: () => [app, game],
    url: app.url,
    getByText: () => ({ first: () => ({ isVisible: async () => false }) }),
  } as unknown as Page;

  await expect(gameFrame(page, 'https://app.example.test', 0)).rejects.toThrow('mounted no game frame');
  await expect(gameFrame(page, 'https://app.example.test', 0, { allowLegacy: true })).resolves.toBe(game);
});
