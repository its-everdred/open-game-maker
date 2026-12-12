import { expect, type Locator } from '@playwright/test';

/** Verify both motion preferences without waiting for a full cycle. */
export async function expectAmbientGradient(backdrop: Locator): Promise<void> {
  await expect(backdrop).toBeVisible();
  const page = backdrop.page();
  const gradientPlanes = () =>
    backdrop.evaluate((element) => {
      const swatch = document.createElement('span');
      swatch.hidden = true;
      element.append(swatch);
      const readPlane = (plane: string | null, firstGlow: number) => {
        const style = getComputedStyle(element, plane);
        const colors = [0, 1, 2, 3].map((offset) => {
          swatch.style.color = `var(--ogm-glow-${firstGlow + offset})`;
          return getComputedStyle(swatch).color;
        });
        return {
          image: style.backgroundImage,
          animation: style.animationName,
          duration: style.animationDuration,
          opacity: style.opacity,
          transform: style.transform,
          colors,
        };
      };
      const planes = {
        front: readPlane('::before', 1),
        middle: readPlane('::after', 5),
        base: readPlane(null, 9),
      };
      swatch.remove();
      return planes;
    });

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { front, middle, base } = await gradientPlanes();
  for (const { image, colors } of [front, middle, base]) {
    expect(image).toContain('radial-gradient');
    for (const color of colors) expect(image).toContain(color);
  }
  expect(front).toMatchObject({ animation: 'ogm-backdrop-drift, ogm-backdrop-fade', duration: '64s, 41s' });
  expect(middle).toMatchObject({ animation: 'ogm-backdrop-crossfade', duration: '53s' });

  const motion = await backdrop.evaluate(async (element) => {
    const animations = element
      .getAnimations({ subtree: true })
      .filter((animation) => animation instanceof CSSAnimation && animation.animationName.startsWith('ogm-backdrop-'))
      .map((animation) => ({ animation, time: animation.currentTime, running: animation.playState === 'running' }));
    try {
      for (const { animation } of animations) animation.pause();
      await Promise.all(animations.map(({ animation }) => animation.ready));
      const frames = [10_000, 36_000].map((time) => {
        for (const { animation } of animations) animation.currentTime = time;
        const before = getComputedStyle(element, '::before');
        const after = getComputedStyle(element, '::after');
        return {
          transform: before.transform,
          frontOpacity: Number(before.opacity),
          middleOpacity: Number(after.opacity),
        };
      });
      return { count: animations.length, frames };
    } finally {
      for (const { animation, time, running } of animations) {
        animation.currentTime = time;
        if (running) animation.play();
      }
    }
  });
  expect(motion.count).toBe(3);
  const [early, late] = motion.frames;
  expect(late!.transform).not.toBe(early!.transform);
  expect(late!.frontOpacity).toBeLessThan(early!.frontOpacity);
  expect(late!.middleOpacity).toBeGreaterThan(early!.middleOpacity);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await gradientPlanes();
  expect(still.front).toMatchObject({ image: front.image, animation: 'none', opacity: '1', transform: 'none' });
  expect(still.middle).toMatchObject({ animation: 'none', opacity: '0' });
}
