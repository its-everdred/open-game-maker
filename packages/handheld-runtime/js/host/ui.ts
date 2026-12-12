import type { OverlayCommand } from './native.js';

const glyphs: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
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
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
};

export const pauseItems = ['Resume', 'Restart', 'Quit to library'] as const;

type Surface = 'playing' | 'paused' | 'flushing' | 'sleeping' | 'loading' | 'crashed';

export function overlayCommands(
  width: number,
  height: number,
  surface: Surface,
  selected: number,
  notice?: string,
  started = true,
): OverlayCommand[] {
  const list: OverlayCommand[] = [];
  const fill = (x: number, y: number, w: number, h: number, rgba: number) => list.push({ x, y, w, h, rgba });
  const ink = 0xfff6f7fa;
  const muted = 0xffb7c0d1;

  function text(value: string, center: number, top: number, scale: number, color = ink) {
    const letters = value.toUpperCase().slice(0, 28);
    const start = Math.floor(center - ((letters.length * 6 - 1) * scale) / 2);
    for (const [index, character] of [...letters].entries()) {
      const rows = glyphs[character] ?? [];
      for (const [y, row] of rows.entries()) {
        for (let x = 0; x < 5; x += 1) {
          if (row & (16 >> x)) fill(start + (index * 6 + x) * scale, top + y * scale, scale, scale, color);
        }
      }
    }
  }

  const center = Math.floor(width / 2);
  if (surface === 'sleeping') return list;
  if (surface === 'paused' || surface === 'crashed') {
    const left = Math.max(8, center - 114);
    const panelWidth = width - left * 2;
    const top = Math.max(8, Math.floor((height - 162) / 2));
    fill(0, 0, width, height, 0x86090b13);
    fill(left, top, panelWidth, 162, 0xff202737);
    fill(left, top, panelWidth, 1, 0xff6e7f9b);
    text(surface === 'paused' ? 'Paused' : started ? 'Something went wrong' : 'Could not start', center, top + 16, 1);
    const entries = surface === 'paused' ? pauseItems : ['Back to library'];
    for (const [index, label] of entries.entries()) {
      const y = top + 37 + index * 31;
      const focused = surface === 'crashed' || index === selected;
      fill(left + 14, y, panelWidth - 28, 24, focused ? 0xff3465aa : 0xff2e374b);
      text(label, center, y + 8, 1);
    }
    text('Back', center, top + 140, 1, muted);
  } else if (surface === 'loading' || surface === 'flushing' || notice) {
    const label = notice ?? (surface === 'flushing' ? 'Saving' : 'Loading');
    const pillWidth = Math.min(width - 16, Math.max(108, label.length * 6 + 18));
    const y = Math.max(8, height - 35);
    fill(center - Math.floor(pillWidth / 2), y, pillWidth, 22, 0xe6252e42);
    text(label, center, y + 7, 1);
  }
  return list;
}
