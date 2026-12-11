import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

type Colour = [number, number, number, number];
const tokens = JSON.parse(readFileSync(join(process.cwd(), '../../docs/design/ogm-glass/tokens.json'), 'utf8'));
function colour(value: string): Colour {
  if (value.startsWith('#'))
    return [0, 2, 4].map((i) => parseInt(value.slice(i + 1, i + 3), 16) / 255).concat(1) as Colour;
  const v = value.match(/[\d.]+/g)?.map(Number);
  if (!v || v.length < 3) throw new Error(`Unsupported colour: ${value}`);
  return [v[0]! / 255, v[1]! / 255, v[2]! / 255, v[3] ?? 1];
}
function over(fg: Colour, bg: Colour): Colour {
  return [0, 1, 2].map((i) => fg[i]! * fg[3] + bg[i]! * (1 - fg[3])).concat(1) as Colour;
}
function contrast(a: Colour, b: Colour): number {
  const luminance = (c: Colour) =>
    c
      .slice(0, 3)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}
it.each(['dark', 'light'])('%s text and focus contrast over the theme surfaces', (mode) => {
  const overrides: Record<string, string> = mode === 'light' ? tokens.themes.light : {};
  const get = (name: string, value: string) => colour(overrides[name] ?? value);
  const ground = get('ground-night', tokens.color.ground.night.$value);
  const grounds = [ground, ...[1, 2, 3, 4].map((i) => over(get(`glow-${i}`, tokens.color.glow[i].$value), ground))];
  const texts = [
    get('ink-ink', tokens.color.ink.ink.$value),
    get('ink-ink-2', tokens.color.ink['ink-2'].$value),
    get('ink-muted', tokens.color.ink.muted.$value),
  ];
  const focus = get('role-focus', tokens.color.role.focus.$value);
  const fills = [
    get('glass-fill', tokens.glass.fill.$value),
    ...['row', 'field', 'button', 'message-agent', 'tag'].map((n) =>
      get(`component-${n}-fill`, tokens.component[`${n}-fill`]),
    ),
  ];
  for (const bg of grounds) {
    expect(contrast(focus, bg)).toBeGreaterThanOrEqual(3);
    for (const surface of [bg, ...fills.map((fill) => over(fill, bg))]) {
      for (const text of texts) expect(contrast(over(text, surface), surface)).toBeGreaterThanOrEqual(4.5);
    }
    const field = over(get('component-field-fill', tokens.component['field-fill']), bg);
    expect(
      contrast(over(get('component-placeholder', tokens.component.placeholder), field), field),
    ).toBeGreaterThanOrEqual(4.5);
  }
});
