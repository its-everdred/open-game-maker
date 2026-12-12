import type { ActionFrame, PointerControls } from '@ogm/contracts/input';

import { PointerCursor, normalizePointer, type PointerPoint, type PointerRect } from './pointer-cursor.js';

const icons = {
  click:
    '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 3v7H6V9a6 6 0 0 1 6-6z" fill="currentColor"/><path d="M6 10h12"/>',
  secondary:
    '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 3v7h6V9a6 6 0 0 0-6-6z" fill="currentColor"/><path d="M6 10h12"/>',
  drag: '<path d="M8 11V6.5a1.5 1.5 0 0 1 3 0V10V5a1.5 1.5 0 0 1 3 0v5V6.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5A5.5 5.5 0 0 1 5 17.6L3.6 15a1.5 1.5 0 0 1 2.6-1.5L8 16z"/>',
  arrow: '<path d="M4 2.5v17.2l4.6-4.4 3 6.6 3.1-1.4-3-6.5h6.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  stick: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5" fill="currentColor"/>',
  shoulders: '<path d="M2 16c0-6 3-9 8-9h6v9zM38 16c0-6-3-9-8-9h-6v9z" fill="currentColor"/>',
} as const;

function glyph(paths: string, size = 24, width = 24, height = size): string {
  return `<svg viewBox="0 0 ${width} 24" width="${size}" height="${height}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

const face = (active: number) =>
  [
    [12, 4.6],
    [19.4, 12],
    [12, 19.4],
    [4.6, 12],
  ]
    .map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="3.4"${index === active ? ' fill="currentColor"' : ''}/>`)
    .join('');

const styles = `
.ogm-pointer-controls { position:absolute; inset:0; pointer-events:none; color:white }
.ogm-pointer-surface { position:absolute; pointer-events:auto; touch-action:none; cursor:none }
.ogm-pointer-controls :focus-visible { outline:2px solid var(--ogm-role-focus, Highlight); outline-offset:3px }
.ogm-pointer-cursor { position:absolute; width:34px; height:34px; pointer-events:none; filter:drop-shadow(0 3px 6px color-mix(in srgb, CanvasText 55%, transparent)) }
.ogm-pointer-cursor::before { content:''; position:absolute; inset:-17px 17px 17px -17px; border-radius:50%; background:radial-gradient(closest-side,color-mix(in srgb,currentColor 40%,transparent),transparent) }
.ogm-pointer-cursor svg { position:absolute; left:-3px; top:-2px; fill:currentColor; stroke:var(--ogm-ink-dark, CanvasText); stroke-width:1.6 }
.ogm-pointer-controls[data-drag='true'] .ogm-pointer-cursor svg { left:-17px; top:-17px }
.ogm-pointer-box { position:absolute; box-sizing:border-box; border:2px dashed color-mix(in srgb,currentColor 85%,transparent); background:color-mix(in srgb,currentColor 10%,transparent); border-radius:4px }
.ogm-pointer-trail { position:absolute; width:120px; height:120px; overflow:visible; color:color-mix(in srgb,white 55%,transparent) }
.ogm-pointer-buttons { position:absolute; bottom:calc(40px + env(safe-area-inset-bottom,0px)); right:calc(24px + env(safe-area-inset-right,0px)); }
.ogm-pointer-controls[data-side='left'] .ogm-pointer-buttons { right:auto; left:calc(24px + env(safe-area-inset-left,0px)); transform:scaleX(-1) }
.ogm-pointer-controls[data-side='left'] .ogm-pointer-buttons svg { transform:scaleX(-1) }
.ogm-pointer-buttons button { position:absolute; bottom:0; right:0; min-width:44px; min-height:44px; touch-action:manipulation }
.ogm-pointer-buttons button[data-pointer-action='primary'] { width:84px; height:84px }
.ogm-pointer-buttons button[data-pointer-action='secondary'] { width:58px; height:58px; right:100px }
.ogm-pointer-buttons button[data-pointer-action='drag'] { width:58px; height:58px; bottom:100px; right:12px }
.ogm-pointer-buttons button[aria-pressed='true'] { background:color-mix(in srgb,currentColor 28%,transparent) !important; outline:3px solid color-mix(in srgb,currentColor 22%,transparent) }
.ogm-pointer-zoom { position:absolute; right:98px; bottom:80px; display:flex; flex-direction:column;
  background:var(--ogm-pointer-surface); border:1px solid var(--ogm-pointer-rim); border-radius:26px; overflow:hidden }
.ogm-pointer-zoom button { position:static; width:50px; height:50px; border:0 !important; border-radius:0 !important; background:transparent !important }
.ogm-pointer-zoom button+button { border-top:1px solid color-mix(in srgb,currentColor 35%,transparent) !important }
.ogm-pointer-zoom button:focus-visible { outline-offset:-3px }
.ogm-pointer-legend { position:absolute; box-sizing:border-box; left:calc(16px + env(safe-area-inset-left,0px)); bottom:calc(16px + env(safe-area-inset-bottom,0px));
  display:flex; flex-wrap:wrap; align-items:center; gap:8px 16px; min-height:44px; max-width:calc(100% - 32px); padding:6px 16px;
  border-radius:22px; border:1px solid color-mix(in srgb,currentColor 34%,transparent); background:var(--ogm-glass-fill,var(--ogm-pointer-surface));
  font:700 calc(0.9375rem * var(--ogm-text-scale,1))/1 var(--ogm-font-display,system-ui); color:var(--ogm-ink-ink,white) }
.ogm-pointer-legend span { display:flex; align-items:center; gap:7px }
.ogm-pointer-controls [hidden] { display:none }
@media (orientation:landscape) {
  .ogm-pointer-buttons { bottom:calc(30px + env(safe-area-inset-bottom,0px)) }
  .ogm-pointer-zoom { right:96px; bottom:78px }
}
@media (max-height:300px) {
  .ogm-pointer-buttons { bottom:calc(12px + env(safe-area-inset-bottom,0px)) }
  .ogm-pointer-buttons button[data-pointer-action='drag'] { bottom:90px }
}
`;

type PointerOverlayOptions = {
  layer: HTMLElement;
  window: Window;
  document: Document;
  rect(): PointerRect;
  coarse(): boolean;
  createButton(label: string): HTMLButtonElement;
  surface: string;
  rim: string;
  controls: PointerControls;
  playerIndex: number;
  onFrame(frame: ActionFrame): void;
};

const arrows: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

const neutralPad = { x: 0, y: 0, primary: false, secondary: false, drag: false, zoom: 0 };

export class PointerOverlay {
  private readonly root: HTMLElement;
  private readonly surface: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly box: HTMLElement;
  private readonly trail: HTMLElement;
  private readonly buttons: HTMLElement;
  private readonly drag: HTMLButtonElement;
  private readonly legend: HTMLElement;
  private readonly cursor: PointerCursor;
  private readonly lifecycle: AbortController;
  private readonly observer: ResizeObserver | undefined;
  private enabled = false;
  private mouseId: number | undefined;
  private touch: { id: number; x: number; y: number } | undefined;
  private pointing: PointerPoint | undefined;
  private pendingMotion: PointerEvent | undefined;
  private motionFrame: number | undefined;
  private pad = neutralPad;
  private padAt: number | undefined;
  private hintShown = false;
  private hintTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: PointerOverlayOptions) {
    const { document, layer, controls, playerIndex, onFrame } = options;
    this.lifecycle = new (document.defaultView?.AbortController ?? AbortController)();
    if (!document.getElementById('ogm-pointer-style')) {
      const style = document.createElement('style');
      style.id = 'ogm-pointer-style';
      style.textContent = styles;
      document.head.append(style);
    }
    this.root = this.element('ogm-pointer-controls');
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Game pointer controls');
    this.root.style.setProperty('--ogm-pointer-surface', options.surface);
    this.root.style.setProperty('--ogm-pointer-rim', options.rim);
    this.surface = this.element('ogm-pointer-surface');
    this.surface.tabIndex = 0;
    this.surface.setAttribute('role', 'group');
    this.surface.setAttribute('aria-label', 'Game pointer');
    this.surface.setAttribute(
      'aria-description',
      'Use arrow keys to move, Enter or Space to click, Q to right-click, F to toggle drag, and plus or minus to zoom.',
    );
    this.arrow = this.element('ogm-pointer-cursor');
    this.arrow.setAttribute('aria-hidden', 'true');
    this.box = this.element('ogm-pointer-box');
    this.box.setAttribute('aria-hidden', 'true');
    this.trail = this.element('ogm-pointer-trail');
    this.trail.setAttribute('aria-hidden', 'true');
    this.trail.innerHTML =
      '<svg width="120" height="120" viewBox="0 0 120 120" overflow="visible"><circle cx="24" cy="96" r="26" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.5"/><path d="M40 82 94 30" stroke="currentColor" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/></svg>';
    this.buttons = this.element('ogm-pointer-buttons');
    const primary = this.button('Click', 'primary', icons.click, 38, (source) => this.cursor.tap(source, 'primary'));
    const secondary = this.button('Right-click', 'secondary', icons.secondary, 28, (source) =>
      this.cursor.tap(source, 'secondary'),
    );
    this.drag = this.button('Drag', 'drag', icons.drag, 28, (source) => this.toggleDrag(source));
    const zoom = this.element('ogm-pointer-zoom');
    zoom.setAttribute('role', 'group');
    zoom.setAttribute('aria-label', 'Zoom');
    zoom.append(this.button('Zoom in', 'in', icons.plus, 24, (source) => this.cursor.zoom(source, 1)));
    zoom.append(this.button('Zoom out', 'out', icons.minus, 24, (source) => this.cursor.zoom(source, -1)));
    this.buttons.append(primary, secondary, this.drag, zoom);
    this.legend = this.element('ogm-pointer-legend');
    this.legend.hidden = true;
    this.legend.setAttribute('aria-label', 'Gamepad pointer controls');
    this.legend.innerHTML = [
      [glyph(icons.stick), 'Move'],
      [glyph(face(2)), 'Click'],
      [glyph(face(3)), 'Right-click'],
      [glyph(face(0)), 'Drag'],
      [glyph(icons.shoulders, 40, 40, 24), 'Zoom'],
    ]
      .map(([icon, label]) => `<span>${icon}${label}</span>`)
      .join('');
    this.root.append(this.surface, this.trail, this.box, this.arrow, this.buttons, this.legend);
    layer.append(this.root);
    this.cursor = new PointerCursor(controls, playerIndex, (frame) => {
      onFrame(frame);
      this.paint();
    });
    this.listen();
    const Resize = document.defaultView?.ResizeObserver;
    this.observer = Resize ? new Resize(() => this.paint()) : undefined;
    this.observer?.observe(layer);
    this.setEnabled(false);
  }

  setSide(side: 'left' | 'right'): void {
    this.root.dataset.side = side;
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) this.cancel();
    this.enabled = enabled;
    this.root.hidden = !enabled;
    this.paint();
  }

  acceptGamepad(frame: ActionFrame): void {
    if (frame.playerIndex !== this.options.playerIndex) return;
    if (frame.cancelPending) {
      if (this.cursor.state.source === 'gamepad') this.cancel();
      this.pad = neutralPad;
      this.padAt = undefined;
      return;
    }
    const { controls } = this.options;
    const actions = frame.actions;
    const stick = actions[controls.position];
    const zoom = actions[controls.zoom];
    const next = {
      x: typeof stick === 'object' ? stick.x : 0,
      y: typeof stick === 'object' ? stick.y : 0,
      primary: actions[controls.primary] === true,
      secondary: actions[controls.secondary] === true,
      drag: actions[controls.drag] === true,
      zoom: typeof zoom === 'number' ? Math.sign(zoom) : 0,
    };
    const previous = this.pad;
    const elapsed = this.padAt === undefined ? 16 : Math.max(0, Math.min(50, frame.tick - this.padAt));
    this.pad = next;
    this.padAt = frame.tick;
    const moving = next.x !== 0 || next.y !== 0;
    const zoomed = next.zoom !== 0 && next.zoom !== previous.zoom;
    const started =
      (moving && previous.x === 0 && previous.y === 0) ||
      zoomed ||
      (next.primary && !previous.primary) ||
      (next.secondary && !previous.secondary) ||
      (next.drag && !previous.drag);
    if (!this.enabled || (this.cursor.state.source !== 'gamepad' && !started)) return;
    const { position } = this.cursor.state;
    const { width, height } = this.options.rect();
    const applied = this.cursor.update('gamepad', {
      primary: next.primary,
      secondary: next.secondary,
      drag: next.drag,
      position: {
        x: position.x + (next.x * elapsed * 0.55) / Math.max(1, width),
        y: position.y + (next.y * elapsed * 0.55) / Math.max(1, height),
      },
    });
    if (!applied) return;
    if (!this.hintShown && started) {
      this.hintShown = true;
      this.hintTimer = setTimeout(() => {
        this.hintTimer = undefined;
        this.paint();
      }, 5000);
      this.paint();
    }
    if (zoomed) this.cursor.zoom('gamepad', next.zoom);
  }

  dispose(): void {
    this.cancel();
    this.lifecycle.abort();
    this.observer?.disconnect();
    if (this.hintTimer) clearTimeout(this.hintTimer);
    this.root.remove();
  }

  private element(className: string): HTMLDivElement {
    const element = this.options.document.createElement('div');
    element.className = className;
    return element;
  }

  private button(
    label: string,
    action: string,
    icon: string,
    size: number,
    activate: (source: 'touch' | 'keyboard') => void,
  ): HTMLButtonElement {
    const button = this.options.createButton(label);
    button.dataset.pointerAction = action;
    button.innerHTML = glyph(icon, size);
    button.style.color = 'var(--ogm-ink-ink, white)';
    button.style.touchAction = 'manipulation';
    button.addEventListener(
      'click',
      (event) => {
        this.flushMotion();
        activate(event.detail === 0 ? 'keyboard' : 'touch');
      },
      { signal: this.lifecycle.signal },
    );
    return button;
  }

  private listen(): void {
    const { signal } = this.lifecycle;
    const { window, document } = this.options;
    this.surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    this.surface.addEventListener('pointerdown', this.pointerDown, { signal });
    this.surface.addEventListener('pointermove', this.queueMotion, { signal });
    this.surface.addEventListener('pointerup', this.pointerUp, { signal });
    this.surface.addEventListener('pointercancel', this.captureLost, { signal });
    this.surface.addEventListener('lostpointercapture', this.captureLost, { signal });
    this.surface.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.flushMotion();
        this.cursor.update('pointer', { position: this.point(event) });
        this.cursor.zoom('pointer', -event.deltaY);
      },
      { passive: false, signal },
    );
    this.surface.addEventListener('keydown', this.keyDown, { signal });
    this.surface.addEventListener('keyup', this.keyUp, { signal });
    this.surface.addEventListener(
      'blur',
      () => {
        if (this.cursor.state.source === 'keyboard') this.cancel();
      },
      { signal },
    );
    window.addEventListener('blur', this.cancel, { signal });
    window.addEventListener('orientationchange', this.cancel, { signal });
    window.addEventListener('resize', () => this.paint(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.cancel();
      },
      { signal },
    );
  }

  private point(event: MouseEvent): PointerPoint {
    return normalizePointer(event.clientX, event.clientY, this.options.rect());
  }

  private pointerDown = (event: PointerEvent) => {
    if (!this.enabled || this.touch || this.mouseId !== undefined) return;
    event.preventDefault();
    this.flushMotion();
    if (event.pointerType === 'touch') {
      if (!this.cursor.update('touch', {})) return;
      this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.pointing = this.point(event);
    } else if (event.button === 0 || event.button === 2) {
      const applied = this.cursor.update('pointer', {
        position: this.point(event),
        primary: !!(event.buttons & 1),
        secondary: !!(event.buttons & 2),
      });
      if (!applied) return;
      this.mouseId = event.pointerId;
    } else return;
    this.surface.focus({ preventScroll: true });
    try {
      this.surface.setPointerCapture(event.pointerId);
    } catch {
      /* The embedded browser may lack capture. */
    }
    this.paint();
  };

  private queueMotion = (event: PointerEvent) => {
    if (!this.enabled) return;
    if (this.touch ? event.pointerId !== this.touch.id : event.pointerType === 'touch') return;
    if (this.mouseId !== undefined && event.pointerId !== this.mouseId) return;
    if (this.mouseId === event.pointerId) {
      const { primary, secondary } = this.cursor.state;
      const currentButtons = Number(primary) | (secondary ? 2 : 0);
      if ((event.buttons & 3) !== currentButtons) {
        this.flushMotion();
        this.pointerMove(event);
        return;
      }
    }
    this.pendingMotion = event;
    this.motionFrame ??= this.options.window.requestAnimationFrame(this.flushMotion);
  };

  private flushMotion = () => {
    const event = this.pendingMotion;
    this.clearMotion();
    if (event) this.pointerMove(event);
  };

  private clearMotion(): void {
    if (this.motionFrame !== undefined) this.options.window.cancelAnimationFrame(this.motionFrame);
    this.motionFrame = undefined;
    this.pendingMotion = undefined;
  }

  private pointerMove = (event: PointerEvent) => {
    if (!this.enabled) return;
    if (this.touch?.id === event.pointerId) {
      this.cursor.moveBy('touch', event.clientX - this.touch.x, event.clientY - this.touch.y, this.options.rect());
      this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    if (this.touch || event.pointerType === 'touch') return;
    const held = this.mouseId === event.pointerId;
    const primary = held && !!(event.buttons & 1);
    this.cursor.update('pointer', {
      position: this.point(event),
      primary,
      secondary: held && !!(event.buttons & 2),
      drag: primary,
    });
  };

  private pointerUp = (event: PointerEvent) => {
    this.flushMotion();
    if (this.touch?.id === event.pointerId) {
      this.pointerMove(event);
      this.touch = undefined;
      this.pointing = undefined;
      this.paint();
    } else if (this.mouseId === event.pointerId) {
      const primary = !!(event.buttons & 1);
      const secondary = !!(event.buttons & 2);
      if (!primary && !secondary) this.mouseId = undefined;
      this.cursor.update('pointer', {
        position: this.point(event),
        primary,
        secondary,
        drag: primary && this.cursor.state.drag,
      });
    }
  };

  private captureLost = (event: PointerEvent) => {
    if (this.touch?.id === event.pointerId || this.mouseId === event.pointerId) this.cancel();
  };

  private toggleDrag(source: 'touch' | 'keyboard'): void {
    this.cursor.update(source, { drag: this.cursor.state.source !== source || !this.cursor.state.drag });
  }

  private keyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    this.flushMotion();
    const move = arrows[event.code];
    if (move) this.cursor.moveBy('keyboard', move[0] * 18, move[1] * 18, this.options.rect());
    else if (event.code === 'Enter' || event.code === 'Space') {
      if (!event.repeat) this.cursor.update('keyboard', { primary: true });
    } else if (event.code === 'KeyQ' || event.code === 'ContextMenu') {
      if (!event.repeat) this.cursor.update('keyboard', { secondary: true });
    } else if (event.code === 'KeyF') {
      if (!event.repeat) this.toggleDrag('keyboard');
    } else if (event.code === 'Equal' || event.code === 'NumpadAdd') this.cursor.zoom('keyboard', 1);
    else if (event.code === 'Minus' || event.code === 'NumpadSubtract') this.cursor.zoom('keyboard', -1);
    else return;
    event.preventDefault();
  };

  private keyUp = (event: KeyboardEvent) => {
    if (this.cursor.state.source !== 'keyboard') return;
    if (event.code === 'Enter' || event.code === 'Space') this.cursor.update('keyboard', { primary: false });
    if (event.code === 'KeyQ' || event.code === 'ContextMenu') this.cursor.update('keyboard', { secondary: false });
  };

  private cancel = () => {
    this.clearMotion();
    this.mouseId = undefined;
    this.touch = undefined;
    this.pointing = undefined;
    this.cursor.cancel();
    this.paint();
  };

  private paint(): void {
    const layer = this.root.getBoundingClientRect();
    const rect = this.options.rect();
    const left = rect.left - layer.left;
    const top = rect.top - layer.top;
    const { position, dragFrom, source } = this.cursor.state;
    const x = (value: number) => left + value * rect.width;
    const y = (value: number) => top + value * rect.height;
    Object.assign(this.surface.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    Object.assign(this.arrow.style, { left: `${x(position.x)}px`, top: `${y(position.y)}px` });
    const dragging = dragFrom !== undefined;
    if (this.root.dataset.drag !== String(dragging)) {
      this.root.dataset.drag = String(dragging);
      this.arrow.innerHTML = glyph(dragging ? icons.drag : icons.arrow, 34);
    }
    this.drag.setAttribute('aria-pressed', String(dragging));
    this.box.hidden = !dragging;
    if (dragFrom)
      Object.assign(this.box.style, {
        left: `${Math.min(x(position.x), x(dragFrom.x))}px`,
        top: `${Math.min(y(position.y), y(dragFrom.y))}px`,
        width: `${Math.abs(position.x - dragFrom.x) * rect.width}px`,
        height: `${Math.abs(position.y - dragFrom.y) * rect.height}px`,
      });
    this.trail.hidden = !this.pointing || dragging;
    if (this.pointing)
      Object.assign(this.trail.style, { left: `${x(this.pointing.x) - 24}px`, top: `${y(this.pointing.y) - 96}px` });
    this.buttons.hidden = source === 'gamepad' || (!this.options.coarse() && source !== 'touch');
    this.legend.hidden = source !== 'gamepad' || !this.hintTimer;
  }
}
