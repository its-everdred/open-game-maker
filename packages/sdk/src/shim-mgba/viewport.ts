import type { Viewport } from '@ogm/contracts';

/** The GBA framebuffer. */
export const GBA_SCREEN = { width: 240, height: 160 } as const;
/** Height kept clear for the host touch controls on a coarse pointer. */
export const TOUCH_ROW_PX = 140;

/** Fit the native framebuffer into the safe region, reserving the host touch row. */
export function fitViewport(view: Viewport, touch: boolean, screen: { width: number; height: number } = GBA_SCREEN) {
  const { safe } = view;
  const dpr = Number.isFinite(view.dpr) && view.dpr > 0 ? view.dpr : 1;
  const availableWidth = Math.max(0, view.w - (safe.left + safe.right));
  const availableHeight = Math.max(0, view.h - (safe.top + safe.bottom + (touch ? TOUCH_ROW_PX : 0)));
  const fit = Math.min(availableWidth / screen.width, availableHeight / screen.height);
  const deviceScale = Math.floor(fit * dpr);
  // Preserve the uniform fit for undersized viewports, even if device-pixel rounding would collapse it.
  const scale = fit >= 1 && deviceScale > 0 ? deviceScale / dpr : fit;
  const width = screen.width * scale;
  const height = screen.height * scale;
  const centered = (inset: number, available: number, size: number) => {
    const start = inset + (available - size) / 2;
    return Math.max(inset, Math.floor(start * dpr) / dpr);
  };
  return {
    width,
    height,
    left: centered(safe.left, availableWidth, width),
    top: centered(safe.top, availableHeight, height),
  };
}
