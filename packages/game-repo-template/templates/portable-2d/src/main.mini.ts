import type { MiniCanvas } from '@gm/sdk/mini';

import { bitmapCanvas } from './display/bitmap.js';
import { runGame } from './game.js';

type NativeAudio = {
  loadPcm(key: string, samples: Float32Array, rate: number): void;
  play(key: string, options?: { vol: number }): number;
};

type Realm = { canvas: MiniCanvas; audio?: NativeAudio };
const native = globalThis as typeof globalThis & Partial<Realm> & { ogm?: Realm };
const realm = native.canvas ? native : native.ogm;
if (!realm?.canvas) throw new Error('The Mini host must supply its Canvas2D subset');
const canvas = bitmapCanvas(realm.canvas);

const rate = 22_050;
function tone(frequency: number, duration: number): Float32Array {
  return Float32Array.from({ length: Math.floor(rate * duration) }, (_, index) => {
    const time = index / rate;
    const envelope = Math.min(1, time * 150) * (1 - time / duration);
    return Math.sin(time * frequency * 2 * Math.PI) * envelope * 0.32;
  });
}

if (realm.audio) {
  realm.audio.loadPcm('relay', tone(587, 0.12), rate);
  realm.audio.loadPcm('complete', tone(880, 0.22), rate);
}

void runGame({
  menu: canvas,
  context: canvas.getContext('2d'),
  font: '16px latchlight',
  signalFrame() {
    globalThis.dispatchEvent(new Event('gm-frame-ready'));
  },
  showBoard() {},
  cue: (name) => realm.audio?.play(name, { vol: 0.7 }),
  dispose() {},
});
