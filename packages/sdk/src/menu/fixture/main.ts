import type { ActionFrame } from '@ogm/contracts/input';

import { installMiniRealm, type BitmapFontDefinition } from '../../mini/index.js';
import type { MenuItem } from '../index.js';

// One 5×7 bitmap per character used in the fixture.
const glyphRows = {
  A: [14, 17, 17, 31, 17, 17, 17],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  I: [31, 4, 4, 4, 4, 4, 31],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  Y: [17, 17, 10, 4, 4, 4, 4],
  '?': [14, 17, 1, 2, 4, 0, 4],
};

async function fontAtlas() {
  const width = 5;
  const height = 7;
  const entries = Object.entries(glyphRows);
  const atlas = document.createElement('canvas');
  atlas.width = entries.length * width;
  atlas.height = height;
  const context = atlas.getContext('2d')!;
  context.fillStyle = '#fff';
  const glyphs: Record<string, BitmapFontDefinition['glyphs'][string]> = { ' ': [0, 0, 0, 0, 0, 0, 4] };
  entries.forEach(([letter, rows], index) => {
    const x = index * width;
    glyphs[letter] = [x, 0, width, height, 0, 0, width + 1];
    rows.forEach((row, y) => {
      for (let col = 0; col < width; col++) {
        if ((row >> (width - 1 - col)) & 1) context.fillRect(x + col, y, 1, 1);
      }
    });
  });
  return { bitmap: await createImageBitmap(atlas), glyphs };
}

const canvas = document.querySelector('canvas')!;
const { width, height } = canvas;
const raw = canvas.getContext('2d', { willReadFrequently: true })!;
const { bitmap, glyphs } = await fontAtlas();
const { canvas: root, registerBitmapFont } = installMiniRealm(canvas);
registerBitmapFont({ family: 'fixture', size: 8, lineHeight: 8, ascent: 7, atlas: 'fixture.png', glyphs }, bitmap);
root.getContext('2d').font = '16px fixture';

const { createMenu } = await import('../index.js');
const { deliverMenuFrame, setMenuControlInputs } = await import('../host-frames.js');

setMenuControlInputs({
  actions: { navigate: 'stick', accept: 'button', cancel: 'button' },
  controls: {
    gameplay: {
      layout: 'dpad',
      stick: 'navigate',
      buttons: [
        { action: 'accept', icon: 'confirm', label: 'Confirm', behavior: 'tap' },
        { action: 'cancel', icon: 'back', label: 'Back', behavior: 'tap' },
      ],
    },
  },
});

const screens: { title: string; readonly focused: string | undefined; dispose(): void }[] = [];
let resets = 0;
let tick = 0;

function closeScreen() {
  screens.pop()?.dispose();
}

function openScreen(title: string, items: readonly MenuItem[]) {
  const rootScreen = screens.length === 0;
  const menu = createMenu({ root, title, items, rootScreen, onBack: rootScreen ? undefined : closeScreen });
  screens.push({
    title,
    get focused() {
      return menu.focused?.label;
    },
    dispose: () => menu.dispose(),
  });
}

function openConfirm() {
  openScreen('RESET SAVE?', [
    { label: 'CANCEL', primary: true, onSelect: closeScreen },
    {
      label: 'RESET',
      onSelect: () => {
        resets++;
        closeScreen();
      },
    },
  ]);
}

function openOptions() {
  openScreen('OPTIONS', [
    { label: 'SOUND', primary: true, onSelect: () => undefined },
    { label: 'RESET', onSelect: openConfirm },
  ]);
}

openScreen('MINI MENU', [
  { label: 'PLAY', primary: true, onSelect: () => undefined },
  { label: 'OPTIONS', onSelect: openOptions },
]);

const fixture = {
  send(actions: ActionFrame['actions'], act: boolean) {
    deliverMenuFrame({ source: 'gamepad', playerIndex: 0, tick: tick++, actions }, act);
    const active = screens.at(-1);
    return { screen: active?.title, focused: active?.focused, resets };
  },
  readPixels() {
    // The host retained its own 2D context before the shim installed.
    const { data } = raw.getImageData(0, 0, width, height);
    const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height);
    const colors = new Set<number>();
    let checksum = 0;
    for (const pixel of pixels) {
      colors.add(pixel);
      checksum = Math.imul(checksum, 31) + pixel;
    }
    return { checksum, colors: colors.size };
  },
};

declare global {
  interface Window {
    __miniMenuFixture: typeof fixture;
  }
}

window.__miniMenuFixture = fixture;
