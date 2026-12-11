import { currentBuild } from '../../app/app-version';
import type { Pointed } from '../executor-thread/thread';

// Point at it (#2490): what the owner tapped, named the way the UI library names it, so the Executor's ticket can say
// "GlassButton on /all" instead of "the thing at the bottom".

// The library's root class for each component (apps/web/src/components/glass). Most follow `ogm-glass-<name>`; these
// are the ones that don't, or that two components share.
const NAMED: Record<string, string> = {
  'ogm-glass-menu-item': 'GlassMenuItem',
  'ogm-glass-message': 'GlassChatMessage',
  'ogm-glass-composer': 'GlassComposerChrome',
  'ogm-glass-banner': 'GlassActivityBanner',
  'ogm-glass-meter': 'GlassResourceMeter',
  'ogm-glass-resources': 'GlassResourceChip',
  'ogm-glass-scrim': 'GlassDialog',
  'ogm-glass-note-field': 'GlassNoteField',
};
// One line without brackets: the note the API writes is a single bracketed line (executor-thread/routes.ts).
const clean = (text: string, max: number) =>
  text
    .replace(/[[\]\r\n]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, max);

function glassName(element: Element): string | undefined {
  const classes = [...element.classList];
  if (classes.includes('ogm-dialog')) return 'GlassDialog';
  const glass = classes.filter((name) => /^ogm-glass-[a-z-]+$/u.test(name));
  const match = glass.find((name) => name !== 'ogm-glass-pane' && name !== 'ogm-glass-row') ?? glass[0];
  if (!match) return undefined;
  if (match === 'ogm-glass-input') return element.tagName === 'TEXTAREA' ? 'GlassTextarea' : 'GlassInput';
  return (
    NAMED[match] ??
    'Glass' +
      match
        .slice('ogm-glass-'.length)
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('')
  );
}

/** The element the owner means: the nearest library component around the tap, else what was tapped. */
export function pointTarget(tapped: Element): { element: Element; component: string } {
  for (let node: Element | null = tapped; node && node !== document.body; node = node.parentElement) {
    const name = glassName(node);
    if (name) return { element: node, component: name };
  }
  // Not a library component: its tag and first class still find it in the code.
  const first = (tapped.getAttribute('class') ?? '').split(/\s+/u).find(Boolean);
  return { element: tapped, component: clean(`${tapped.tagName.toLowerCase()}${first ? `.${first}` : ''}`, 80) };
}

export function pointLabel(element: Element): string | undefined {
  const text =
    element.getAttribute('aria-label') ||
    (element instanceof HTMLElement ? element.innerText : element.textContent) ||
    element.getAttribute('alt') ||
    element.getAttribute('title') ||
    '';
  return clean(text, 120) || undefined;
}

export function viewport(win: Window = window): string {
  const ratio = Math.round(win.devicePixelRatio * 100) / 100;
  return `${Math.round(win.innerWidth)}x${Math.round(win.innerHeight)}@${ratio}x`;
}

export function webBuild(): string {
  const build = (import.meta.env.VITE_WEB_BUILD_SHA as string | undefined) ?? currentBuild() ?? 'dev';
  return /^[\w.-]{1,64}$/u.test(build) ? build : 'dev';
}

const PAD = 24;
const CAPTURE_TIMEOUT_MS = 10_000;
let captureInFlight = false;

// The renderer does not preserve scroll offsets in its clone; omit a misleading image until it can.
export function hasScrollOffset(element: Element): boolean {
  if (window.scrollX !== 0 || window.scrollY !== 0) return true;
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (node.scrollLeft !== 0 || node.scrollTop !== 0) return true;
  }
  return false;
}

// A stalled image conversion must not keep the owner from commenting without a crop.
export async function boundedCapture(capture: Promise<Blob | undefined>): Promise<Blob | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      capture,
      new Promise<undefined>((resolve) => {
        timer = setTimeout(resolve, CAPTURE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// A crop of the screen around the element. Best effort: a page that cannot be drawn (a cross-origin frame, a tainted
// canvas) still sends the component, route, viewport and build.
export async function cropAround(element: Element, skip: Element | null): Promise<Blob | undefined> {
  if (hasScrollOffset(element)) return undefined;
  try {
    const { toCanvas } = await import('html-to-image');
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const page = await toCanvas(document.body, {
      pixelRatio: scale,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      filter: (node) => node !== skip,
    });
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left - PAD);
    const top = Math.max(0, rect.top - PAD);
    const width = Math.min(window.innerWidth, rect.right + PAD) - left;
    const height = Math.min(window.innerHeight, rect.bottom + PAD) - top;
    if (width <= 0 || height <= 0) return undefined;
    const crop = document.createElement('canvas');
    crop.width = Math.round(width * scale);
    crop.height = Math.round(height * scale);
    crop
      .getContext('2d')
      ?.drawImage(page, left * scale, top * scale, crop.width, crop.height, 0, 0, crop.width, crop.height);
    return await new Promise<Blob | undefined>((resolve) =>
      crop.toBlob((blob) => resolve(blob ?? undefined), 'image/webp', 0.9),
    );
  } catch {
    return undefined;
  }
}

export async function describePoint(element: Element, component: string, skip: Element | null): Promise<Pointed> {
  const label = pointLabel(element);
  let crop: Blob | undefined;
  if (!captureInFlight) {
    captureInFlight = true;
    const capture = cropAround(element, skip);
    void capture.finally(() => {
      captureInFlight = false;
    });
    crop = await boundedCapture(capture);
  }
  return {
    component,
    ...(label ? { label } : {}),
    route: `${location.pathname}${location.search}`.slice(0, 300),
    viewport: viewport(),
    build: webBuild(),
    ...(crop ? { crop } : {}),
  };
}
