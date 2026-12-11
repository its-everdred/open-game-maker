import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GlassScrollParallax } from './GlassScrollParallax';
import { refreshScrollParallax } from './scroll-parallax';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('batches cards, settles at the viewport centre, and disables motion when requested', () => {
  let nextFrame: FrameRequestCallback | undefined;
  let change: (() => void) | undefined;
  const media = {
    matches: false,
    addEventListener: vi.fn((_name: string, callback: () => void) => {
      change = callback;
    }),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('matchMedia', () => media);
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      nextFrame = callback;
      return 1;
    }),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const { container, unmount } = render(
    <>
      <GlassScrollParallax />
      <GlassScrollParallax />
    </>,
  );
  const [first, second] = [...container.children] as HTMLElement[];
  first!.getBoundingClientRect = () => ({ top: 0, height: window.innerHeight }) as DOMRect;
  second!.getBoundingClientRect = () => ({ top: window.innerHeight, height: 100 }) as DOMRect;
  nextFrame!(0);
  expect(first!.style.getPropertyValue('--scroll-tilt')).toBe('0.00deg');
  expect(second!.style.getPropertyValue('--scroll-tilt')).toBe('-3.00deg');
  expect(second!.style.getPropertyValue('--scroll-art-shift')).toBe('2.00px');
  second!.getBoundingClientRect = () => ({ top: 0, height: window.innerHeight }) as DOMRect;
  refreshScrollParallax();
  nextFrame!(0);
  expect(second!.style.getPropertyValue('--scroll-tilt')).toBe('0.00deg');
  expect(second!.style.getPropertyValue('--scroll-art-scale')).toBe('1.000');
  second!.getBoundingClientRect = () => ({ top: window.innerHeight, height: 100 }) as DOMRect;
  media.matches = true;
  change!();
  nextFrame!(0);
  expect(second!.style.getPropertyValue('--scroll-tilt')).toBe('0.00deg');
  expect(media.addEventListener).toHaveBeenCalledTimes(1);
  unmount();
  expect(media.removeEventListener).toHaveBeenCalledTimes(1);
});
