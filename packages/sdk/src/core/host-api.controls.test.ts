import { expect, it } from 'vitest';
import { SdkHostApi } from './host-api.js';

it('tells the host which touch controls each screen needs', () => {
  const sent: [string, unknown][] = [];
  const host = new SdkHostApi(
    (type, payload) => sent.push([type, payload]),
    () => undefined,
  );
  host.controls.set({ layout: 'none' });
  host.controls.set({ layout: 'menu' });
  host.controls.set({ layout: 'gameplay' });
  expect(sent).toEqual([
    ['host.controls', { layout: 'none' }],
    ['host.controls', { layout: 'menu' }],
    ['host.controls', { layout: 'gameplay' }],
  ]);
});

it('sends the count each button shows with the screen’s controls (#2395)', () => {
  const sent: [string, unknown][] = [];
  const host = new SdkHostApi(
    (type, payload) => sent.push([type, payload]),
    () => undefined,
  );
  host.controls.set({ layout: 'gameplay', badges: { healthPotion: 2, firePotion: 0 } });
  /* Counts the host cannot draw are clamped, so the layout change they ride with is never dropped. */
  host.controls.set({ layout: 'menu', badges: { arrows: 1500, gold: 2.5, debt: -1, odd: Number.NaN } });
  expect(sent).toEqual([
    ['host.controls', { layout: 'gameplay', badges: { healthPotion: 2, firePotion: 0 } }],
    ['host.controls', { layout: 'menu', badges: { arrows: 999, gold: 2, debt: 0 } }],
  ]);
});
