import type { Viewport } from '@ogm/contracts';

/** The GBA framebuffer. */
export const GBA_SCREEN = { width: 240, height: 160 } as const;
/** Height kept clear for the host touch controls on a coarse pointer. */
export const TOUCH_ROW_PX = 140;

/** Fit the native framebuffer into the safe region, reserving the host touch row. */
export function fitViewport(
  view: Viewport,
  touch: boolean,
  screen: { width: number; height: number } = GBA_SCREEN,
) {
  const { safe } = view;
  const availableWidth = Math.max(0, view.w - safe.left - safe.right);
  const availableHeight = Math.max(0, view.h - safe.top - safe.bottom - (touch ? TOUCH_ROW_PX : 0));
  const fit = Math.min(availableWidth / screen.width, availableHeight / screen.height);
  // A viewport smaller than the native framebuffer must shrink uniformly.
  const scale = fit >= 1 ? Math.floor(fit) : fit;
  const width = screen.width * scale;
  const height = screen.height * scale;
  return {
    width,
    height,
    left: safe.left + (availableWidth - width) / 2,
    top: safe.top + (availableHeight - height) / 2,
  };
}
