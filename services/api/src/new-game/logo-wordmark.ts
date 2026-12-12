import { createHash } from 'node:crypto';

import sharp from 'sharp';

const styles = [
  { font: 'sans-serif', weight: 900 },
  { font: 'serif', weight: 900 },
  { font: 'monospace', weight: 900 },
  { font: 'serif', weight: 700 },
];

const escapeXml = (text: string) =>
  text.replace(/[&<>]/gu, (value) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[value]!);

function titleLines(title: string): string[] {
  const clean = title.match(/[\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu)?.join('') ?? '';
  if (!/[^\p{White_Space}\p{Default_Ignorable_Code_Point}]/u.test(clean)) return ['New game'];
  const words = clean.match(/\S{1,24}/gu) ?? ['New game'];
  if (words.length === 1) return words;
  if (clean.length <= 46) {
    const middle = Math.ceil(words.length / 2);
    return [words.slice(0, middle).join(' '), words.slice(middle).join(' ')];
  }
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last && last.length + word.length + 1 < 24) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Render an offline wordmark as a transparent PNG so a build can proceed while art is unavailable. */
export async function logoWordmark(title: string, seed: string, index: number): Promise<Buffer> {
  const digest = createHash('sha256').update(seed).digest();
  const style = styles[(index + digest[0]!) % styles.length]!;
  const hue = (digest.readUInt16BE(1) + index * 90) % 360;
  const fill = `hsl(${hue}, 86%, 68%)`;
  const shade = `hsl(${hue}, 65%, 16%)`;
  const accent = `hsl(${(hue + 35) % 360}, 87%, 76%)`;
  const lines = titleLines(title);
  const longest = Math.max(...lines.map((line) => [...line].length));
  const size = Math.min(100, 220 / lines.length, 520 / longest);
  const text = lines
    .map((line, lineIndex) => {
      const y = 144 + (lineIndex - (lines.length - 1) / 2) * size * 0.95;
      return `<text x="320" y="${y}" fill="${lineIndex % 2 ? accent : fill}">${escapeXml(line)}</text>`;
    })
    .join('');
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="288">
      <g text-anchor="middle" dominant-baseline="central" font-family="${style.font}" font-size="${size}"
        font-weight="${style.weight}" stroke="${shade}" stroke-width="${Math.max(2, size * 0.1)}"
        stroke-linejoin="round" paint-order="stroke fill">${text}</g></svg>`),
  )
    .png()
    .toBuffer();
}
