import { runtime } from './runtime.js';

// Five columns by seven rows, one bit per pixel. The diagnostic can display
// results before a Player font or any game assets are available.
const glyphs: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '·': [0, 0, 0, 12, 12, 0, 0],
  '×': [0, 17, 10, 4, 10, 17, 0],
};

const context = () => runtime.canvas.getContext('2d');

export function rect(x: number, y: number, w: number, h: number, color: string): void {
  const ctx = context();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function line(text: string, center: number, y: number, scale = 2, color = '#ffffff'): void {
  const ctx = context();
  ctx.fillStyle = color;
  let x = Math.floor(center - (text.length * 6 - 1) * (scale / 2));
  for (const char of text.toUpperCase()) {
    glyphs[char]?.forEach((bits, row) => {
      for (let column = 0; column < 5; column++) {
        if (bits & (16 >> column)) ctx.fillRect(x + column * scale, y + row * scale, scale, scale);
      }
    });
    x += 6 * scale;
  }
}

export function screen(step: number, title: string, instruction: string): void {
  const { width, height } = runtime.canvas;
  rect(0, 0, width, height, '#121824');
  line(title, width / 2, 17);
  line(instruction, width / 2, 42, 1, '#cee3ee');
  for (let dot = 1; dot <= 8; dot++) {
    rect(width / 2 - 46 + (dot - 1) * 12, height - 18, 7, 7, dot === step ? '#65e2aa' : '#476073');
  }
}

export function testCard(step: number, presenter: string, photo: boolean): void {
  screen(step, presenter.toUpperCase(), 'Arrow up? Up = yes, Down = no');
  const w = runtime.canvas.width;
  for (const x of [16, w - 27]) {
    for (const y of [60, 201]) rect(x, y, 11, 11, '#ffffff');
  }
  line('TOP', w / 2, 65);
  for (let row = 0; row < 20; row++) rect(w / 2 - row, 85 + row, row * 2 + 1, 1, '#65e2aa');
  rect(w / 2 - 4, 104, 9, 24, '#65e2aa');
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) rect(w / 2 - 5 + x, 135 + y, 1, 1, (x + y) % 2 ? '#ffffff' : '#000000');
  }
  const bars = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#0000ff', '#000000'];
  bars.forEach((color, index) => rect(w / 2 - 80 + 20 * index, 155, 20, 32, color));
  if (photo) line('Take photo 1', w / 2, 195, 1);
}
