import { expect, it } from 'vitest';
import type { Page } from 'playwright';
import { gameFrame } from '../src/browser.js';

it('locates the authenticated opaque game frame in the app shell', async () => {
  const app = { url: () => 'https://app.example.test/g/game' };
  const game = { url: () => 'https://games.example.test/frame-bootstrap/game/build/index.html' };
  const page = { frames: () => [app, game] } as unknown as Page;
  expect(await gameFrame(page, 'https://app.example.test', 10)).toBe(game);
});
