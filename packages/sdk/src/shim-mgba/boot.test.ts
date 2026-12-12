import type { GameManifest, Viewport } from '@ogm/contracts';
import { afterEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ runtime: undefined as unknown }));
vi.mock('../core/boot.js', () => ({ boot: vi.fn(async () => state.runtime) }));
vi.mock('./first-frame.js', () => ({ observeFirstFrame: () => () => {} }));
vi.mock('./standalone.js', () => ({ installStandaloneHost: () => {} }));

import { bootMgba } from './boot.js';
import { GBA_GAMEPLAY_CONTROLS, GBA_MENU_CONTROLS } from './manifest.js';

const view: Viewport = {
  w: 844,
  h: 390,
  dpr: 3,
  orientation: 'landscape',
  safe: { left: 0, right: 0, top: 0, bottom: 0 },
};

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('fits the running shim using the game-declared control sets without starting an emulator', async () => {
  document.body.innerHTML = '<div id="game"></div>';
  const root = document.querySelector<HTMLElement>('#game')!;
  vi.spyOn(document.body, 'append').mockImplementation(() => {}); // Do not load the emulator script.
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  state.runtime = {
    host: { viewport: { current: () => view, onChange: () => () => {} }, capabilities: new Set() },
    attachInput() {},
    onStep() {},
    clock: { advance() {} },
    hooks: { ready: false },
    send() {},
  };
  const manifest = {
    id: 'rom',
    inputs: { actions: {}, controls: { gameplay: GBA_GAMEPLAY_CONTROLS, menu: GBA_MENU_CONTROLS } },
  } as unknown as GameManifest;
  await bootMgba({ build: 'test', manifest });
  expect(Number.parseFloat(root.style.width)).toBe(400);
  window.dispatchEvent(new Event('pagehide'));

  const twoStick = { ...GBA_GAMEPLAY_CONTROLS, layout: 'two-stick' as const, secondStick: 'aim' };
  await bootMgba({
    build: 'test',
    manifest: { ...manifest, inputs: { ...manifest.inputs, controls: { gameplay: twoStick } } },
  });
  expect(Number.parseFloat(root.style.width)).toBe(320);
});
