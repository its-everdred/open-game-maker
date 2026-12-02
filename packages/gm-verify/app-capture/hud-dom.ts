import type { HudRect, HudText } from '../src/hud';

/**
 * Runs inside the game frame. Self-contained: Playwright serializes it into the page.
 * Lists visible DOM text with its size, colour and what lies behind it; canvas-drawn text is not seen here.
 */
export function inspectHudText(): HudText[] {
  const rgba = (value: string): number[] | null => {
    const parts = /rgba?\(([^)]+)\)/u
      .exec(value)?.[1]
      ?.split(/[\s,/]+/u)
      .filter(Boolean)
      .map(Number);
    if (!parts || parts.length < 3 || parts.some((part) => !Number.isFinite(part))) return null;
    return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
  };
  const shown = (element: Element) => {
    for (let item: Element | null = element; item; item = item.parentElement) {
      const style = getComputedStyle(item);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  // Hit testing skips pointer-events:none, which most HUD layers use; lift it while reading the stack.
  const lift = document.createElement('style');
  lift.textContent = '* { pointer-events: auto !important }';
  document.head.append(lift);
  const found: HudText[] = [];
  try {
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      if (found.length >= 200) break;
      if (element.closest('script, style, noscript, template, svg, canvas')) continue;
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join(' ')
        .replace(/\s+/gu, ' ')
        .trim();
      if (!text) continue;
      const bounds = element.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0 || !shown(element)) continue;
      const x = Math.min(Math.max(bounds.left + bounds.width / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max(bounds.top + bounds.height / 2, 0), innerHeight - 1);
      if (bounds.right <= 0 || bounds.bottom <= 0 || bounds.left >= innerWidth || bounds.top >= innerHeight) continue;
      const stack = document.elementsFromPoint(x, y);
      const own = stack.indexOf(element);
      if (own < 0) continue;
      const style = getComputedStyle(element);
      let outlined = style.textShadow !== 'none' || parseFloat(style.webkitTextStroke || '0') > 0;
      const layers: number[][] = [];
      let opaque = false;
      for (const below of stack.slice(own)) {
        const belowStyle = getComputedStyle(below);
        if (belowStyle.backgroundImage !== 'none' || belowStyle.backdropFilter !== 'none') {
          outlined = true;
          break;
        }
        const color = rgba(belowStyle.backgroundColor);
        if (color && color[3]! > 0) layers.push(color);
        if (color && color[3]! >= 1) {
          opaque = true;
          break;
        }
        // Text over the scene: what shows through varies, so the worst background is judged instead.
        if (/^(?:CANVAS|IMG|VIDEO|IFRAME)$/u.test(below.tagName) || below instanceof SVGElement) break;
      }
      found.push({
        text: text.slice(0, 40),
        rect: { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height },
        fontPx: parseFloat(style.fontSize),
        bold: Number(style.fontWeight) >= 700,
        color: rgba(style.color),
        layers,
        opaque,
        outlined,
      });
    }
  } finally {
    lift.remove();
  }
  return found;
}

/** Runs in the app page: the host's own controls over the game, read live. */
export function inspectHostZones(): { name: string; rect: HudRect }[] {
  const controls = document.querySelectorAll<HTMLElement>(
    '.game-frame iframe ~ div :is([data-action], [data-stick]), button[aria-label="Menu"], button[aria-label="Back"]',
  );
  return [...controls].flatMap((element) => {
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (bounds.width <= 0 || bounds.height <= 0 || style.visibility === 'hidden' || element.closest('[hidden]'))
      return [];
    return [
      {
        name: element.getAttribute('aria-label') ?? element.dataset.action ?? 'control',
        rect: { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height },
      },
    ];
  });
}
