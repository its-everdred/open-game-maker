import { createAudio, type GmAudio } from '@gm/sdk/audio';
import { defaultInputMapping } from '@gm/sdk/camera';
import { fitIntegerPixels, type BuildKind } from '@gm/sdk/core';
import type { MiniContext } from '@gm/sdk/mini';

import { runGame } from './game.js';
import { installPreviewHost } from './preview-host.js';
import './stage.css';

declare const __GM_BUILD__: BuildKind;
const canvas = document.querySelector<HTMLCanvasElement>('#board')!;
const menu = document.querySelector<HTMLElement>('#menus')!;
const context = canvas.getContext('2d')!;
const font = '18px monospace';
let redraw = () => {};
const layout = fitIntegerPixels(canvas, { width: 320, height: 240 }, (scale) => {
  if (scale > 0) {
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.imageSmoothingEnabled = false;
  }
  redraw();
});
let audio: GmAudio | undefined;

const hostOrigin = installPreviewHost(__GM_BUILD__);
void runGame(
  {
    menu,
    context: context as unknown as MiniContext,
    font,
    signalFrame() {
      globalThis.dispatchEvent(new Event('gm-frame-ready'));
    },
    showBoard(visible) {
      canvas.toggleAttribute('hidden', !visible);
      menu.hidden = visible;
    },
    cue(name) {
      if (!navigator.userActivation?.hasBeenActive) return;
      audio ??= createAudio({ rng: () => 0.5 });
      audio.zzfx(name === 'relay' ? [0.55, 0, 587, 0.01, 0.04, 0.09] : [0.65, 0, 880, 0.01, 0.08, 0.18]);
    },
    attachBrowserInput: {
      canvas,
      mapping: defaultInputMapping('topdown', { keyboard: { Enter: 'confirm', Space: 'pulse', Backspace: 'back' } }),
    },
    onResize(draw) {
      redraw = draw;
      layout.resize();
    },
    dispose() {
      layout.dispose();
      audio?.dispose();
    },
  },
  { hostOrigin, build: __GM_BUILD__ },
).then((runtime) => {
  window.addEventListener('pagehide', () => runtime.dispose(), { once: true });
});
