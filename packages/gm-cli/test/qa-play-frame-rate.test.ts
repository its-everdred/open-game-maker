import { expect, it } from 'vitest';
import { classifyPlayFrameRate } from '../src/qa-play-frame-rate.js';

it('classifies a starved shell as a host problem at the frame floor', () => {
  expect(classifyPlayFrameRate(0)).toContain('host frame starvation');
  expect(classifyPlayFrameRate(9)).toContain('host frame starvation');
  expect(classifyPlayFrameRate(10)).toBeUndefined();
  expect(classifyPlayFrameRate(undefined)).toBeUndefined();
});
