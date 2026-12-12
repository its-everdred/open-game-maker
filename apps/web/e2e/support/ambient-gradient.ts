import { expect, type Locator } from '@playwright/test';

/** Verify both motion preferences without waiting for a full cycle. */
export async function expectAmbientGradient(backdrop: Locator): Promise<void> {
  await expect(backdrop).toBeVisible();
  const page = backdrop.page();
  const gradientPlanes = () =>
    backdrop.evaluate((element) =>
      ['::before', '::after'].map((plane) => {
        const style = getComputedStyle(element, plane);
        return { image: style.backgroundImage, animation: style.animationName };
      }),
    );

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const [base, transition] = await gradientPlanes();
  expect(base?.image).toContain('radial-gradient');
  expect(transition?.image).toContain('radial-gradient');
  expect(transition?.image).not.toBe(base?.image);
  expect(base?.animation).toBe('ogm-backdrop-drift');
  expect(transition?.animation).toBe('ogm-backdrop-crossfade');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await gradientPlanes()).toEqual([
    { image: base?.image, animation: 'none' },
    { image: 'none', animation: 'none' },
  ]);
}
