import { expect, it, vi } from 'vitest';
import { gateParityScope, requiresParity } from './parity-scope.js';

it('passes a UI ticket without a mock through untouched without running the gate', () => {
  const card = { ticket: 42, shared: [{ src: 'existing.png' }] };
  const gate = vi.fn(() => undefined);
  expect(gateParityScope(card, ['role:ui'], undefined, gate)).toBe(card);
  expect(gate).not.toHaveBeenCalled();
});

it('gates design tickets and screens with recorded references', () => {
  expect(requiresParity(['role:design'])).toBe(true);
  expect(requiresParity(['role:ui'], { source: 'design/index.html' })).toBe(true);
  expect(requiresParity(['role:ui'], { target: 'review/mock.png' })).toBe(true);
  expect(requiresParity(['role:ui'], { source: '  ', target: '' })).toBe(false);
  const gate = vi.fn(() => undefined);
  expect(gateParityScope({ ticket: 42 }, ['role:design'], undefined, gate)).toBeUndefined();
  expect(gate).toHaveBeenCalledOnce();
});
