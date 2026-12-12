import sharp from 'sharp';
import { expect, it } from 'vitest';

import { ICONS } from './icons';

it('keeps every icon a Phosphor 256 grid SVG drawn in currentColor', () => {
  for (const [name, svg] of Object.entries(ICONS)) {
    expect(svg, name).toMatch(/^<svg viewBox="-?\d+ -?\d+ 256 256" fill="currentColor" aria-hidden="true">.+<\/svg>$/s);
  }
  expect(Object.keys(ICONS)).toEqual(expect.arrayContaining(['bug', 'close', 'soundOn', 'soundOff']));
});

it('keeps the retired hammer icon out of the menu icon set', () => {
  expect(ICONS).not.toHaveProperty('hammer');
});

it('centres the New Game castle drawing in its view box', async () => {
  const { info } = await sharp(Buffer.from(ICONS['ng-castle']!)).trim().toBuffer({ resolveWithObject: true });
  const centerY = info.height / 2 - info.trimOffsetTop!;
  expect(Math.abs(centerY - 128)).toBeLessThanOrEqual(1);
});
