import type { GameManifest } from '@ogm/contracts/game';
import type { ActionFrame, ActionValue, ControlsLayout, RigInputMapping, TouchIcon } from '@ogm/contracts/input';

import { iconForWords, TOUCH_ICON_SVG } from './touch-icons.js';

type TouchMode = RigInputMapping['touch'];

const EDGE = 24;
const STICK_SIZE = 100;
const BUTTON_PITCH = 76;
const DOUBLE_DROP_MS = 350;
/* What `@gm/sdk/menu` reads: the first stick moves focus, the first button confirms and the third goes back. */
const MENU_BUTTONS = [0, 2];

/** `rotateCCW` → `Rotate CCW`, `soft_drop` → `Soft drop`: what a player hears, never the raw id. */
export function actionLabel(action: string): string {
  const words = action
    .replace(/[_-]+/gu, ' ')
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .trim()
    .split(/\s+/u)
    .map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The game's declared icon for a button, else one picked from the action's words; never a letter or the raw id. */
export function actionIcon(action: string, declared?: GameManifest['inputs']['icons']): TouchIcon {
  return (
    (declared && Object.hasOwn(declared, action) ? declared[action] : undefined) ?? iconForWords(actionLabel(action))
  );
}

export interface TouchOverlayOptions {
  layer: HTMLElement;
  inputs: GameManifest['inputs'];
  touch: TouchMode;
  playerIndex: number;
  onFrame: (frame: ActionFrame) => void;
  now?: () => number;
  coarsePointer?: () => boolean;
  window?: Window;
  document?: Document;
}

export class TouchOverlay {
  private readonly now: () => number;
  private readonly coarsePointer: () => boolean;
  private readonly hostWindow: Window;
  private readonly hostDocument: Document;
  private readonly actions: Record<string, ActionValue> = {};
  private inputs: GameManifest['inputs'];
  private touch: TouchMode;
  private enabled = true;
  private layout: ControlsLayout = 'gameplay';
  private loading = false;
  private outsideMenu: HTMLElement[] = [];
  private suppressedUntil = -Infinity;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private keepaliveTimer: ReturnType<typeof setInterval> | undefined;
  private lastDownTap: number | undefined;
  private buttonResets: (() => void)[] = [];
  private readonly heldButtons = new Set<string>();
  private shortcutDrop: string | undefined;

  constructor(private readonly options: TouchOverlayOptions) {
    this.inputs = options.inputs;
    this.touch = options.touch;
    this.now = options.now ?? (() => performance.now());
    this.hostWindow = options.window ?? window;
    this.hostDocument = options.document ?? document;
    this.coarsePointer =
      options.coarsePointer ?? (() => this.hostWindow.matchMedia?.('(pointer: coarse)').matches ?? false);
    Object.assign(options.layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    this.hostWindow.addEventListener('keydown', this.onKeydown);
    this.hostDocument.addEventListener('gesturestart', this.preventGesture, { passive: false });
    this.render();
  }

  setInputs(inputs: GameManifest['inputs'], touch: TouchMode): void {
    this.deactivate(true);
    this.inputs = inputs;
    this.touch = touch;
    for (const action of Object.keys(this.actions)) delete this.actions[action];
    this.render();
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled && !enabled) this.deactivate(true);
    this.enabled = enabled;
    this.refreshVisibility();
  }

  /** The game's choice for its current screen; `menu` keeps only what a menu reads, in the same places. */
  setLayout(layout: ControlsLayout): void {
    if (layout === this.layout) return;
    this.deactivate(true);
    this.layout = layout;
    if (this.inputs.touchGroups) this.render();
    else {
      this.applyLayout();
      this.refreshVisibility();
    }
  }

  /** Hidden while the game has not drawn its first frame. */
  setLoading(loading: boolean): void {
    if (loading) this.deactivate(true);
    this.loading = loading;
    this.refreshVisibility();
  }

  noteGamepadInput(at = this.now()): void {
    this.suppress(at);
  }

  noteKeyboardInput(at = this.now()): void {
    this.suppress(at);
  }

  dispose(): void {
    this.deactivate(false);
    this.hostWindow.removeEventListener('keydown', this.onKeydown);
    this.hostDocument.removeEventListener('gesturestart', this.preventGesture);
    if (this.showTimer) clearTimeout(this.showTimer);
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer);
    this.options.layer.replaceChildren();
  }

  private render(): void {
    const layer = this.options.layer;
    layer.replaceChildren();
    this.buttonResets = [];
    this.outsideMenu = [];
    const entries = Object.entries(this.inputs.actions);
    if (this.touch === 'tap') return this.refreshVisibility();
    const groups = this.inputs.touchGroups;
    if (groups && this.layout === 'gameplay') {
      for (const side of ['left', 'right'] as const) {
        groups[side].forEach((action, index) => {
          if (this.inputs.actions[action] !== 'button') return;
          const button = this.createButton(action, 0, EDGE, 2);
          button.style.right = side === 'right' ? `${EDGE + (1 - index) * BUTTON_PITCH}px` : 'auto';
          button.style.left = side === 'left' ? `${EDGE + index * BUTTON_PITCH}px` : 'auto';
          layer.append(button);
        });
      }
      return this.refreshVisibility();
    }
    const sticks = entries.filter(([, kind]) => kind === 'stick').slice(0, this.touch === 'two-stick' ? 2 : 1);
    sticks.forEach(([action], index) => {
      const stick = this.createStick(action, index);
      if (index > 0) this.outsideMenu.push(stick);
      layer.append(stick);
    });
    const buttons = entries.filter(([, kind]) => kind === 'button').slice(0, 5);
    if (entries.filter(([, kind]) => kind === 'button').length > 5) {
      console.warn('TouchOverlay supports at most five button actions');
    }
    /* With a stick in each corner the buttons sit above the right one, three across so they fit a landscape phone. */
    const aboveStick = this.touch === 'two-stick' && sticks.length > 1;
    const base = EDGE + (aboveStick ? STICK_SIZE + 12 : 0);
    const columns = aboveStick ? 3 : 2;
    buttons.forEach(([action], index) => {
      const button = this.createButton(action, index, base, columns);
      if (!MENU_BUTTONS.includes(index)) this.outsideMenu.push(button);
      layer.append(button);
    });
    this.applyLayout();
    this.refreshVisibility();
  }

  private createStick(action: string, index: number): HTMLElement {
    const stick = this.hostDocument.createElement('div');
    stick.dataset.stick = action;
    stick.setAttribute('role', 'button');
    stick.setAttribute('aria-label', actionLabel(action));
    Object.assign(stick.style, {
      position: 'absolute',
      left: index === 0 ? `${EDGE}px` : 'auto',
      right: index === 1 ? `${EDGE}px` : 'auto',
      bottom: `${EDGE}px`,
      width: `${STICK_SIZE}px`,
      height: `${STICK_SIZE}px`,
      borderRadius: '50%',
      background: 'rgba(0, 0, 0, 0.35)',
      border: '1px solid rgba(255, 255, 255, 0.6)',
      pointerEvents: 'auto',
      touchAction: 'none',
    });
    const nub = this.hostDocument.createElement('span');
    nub.style.display = 'block';
    nub.style.width = '44px';
    nub.style.height = '44px';
    nub.style.margin = '28px';
    nub.style.borderRadius = '50%';
    nub.style.background = 'rgba(255, 255, 255, 0.6)';
    stick.append(nub);
    let pointerId: number | undefined;
    let startX = 0;
    let startY = 0;
    const move = (event: PointerEvent) => {
      let x = event.clientX - startX;
      let y = event.clientY - startY;
      const magnitude = Math.hypot(x, y);
      if (magnitude > 50) {
        x *= 50 / magnitude;
        y *= 50 / magnitude;
      }
      this.actions[action] = { x: x / 50, y: y / 50 };
      nub.style.transform = `translate(${x}px, ${y}px)`;
      this.emit();
    };
    stick.addEventListener('pointerdown', (event) => {
      if (!this.shown(stick)) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      try {
        stick.setPointerCapture(pointerId);
      } catch {
        // Some embedded browsers expose PointerEvent without pointer capture.
      }
      this.actions[action] = { x: 0, y: 0 };
      this.startKeepalive();
      this.emit();
    });
    stick.addEventListener('pointermove', (event) => {
      /* A layout change hides the stick under a thumb that keeps dragging; it must not steer anything. */
      if (event.pointerId === pointerId && this.shown(stick)) move(event);
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = undefined;
      this.actions[action] = { x: 0, y: 0 };
      nub.style.transform = '';
      this.emit();
      this.stopKeepaliveIfIdle();
    };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);
    stick.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    return stick;
  }

  private createButton(action: string, index: number, base: number, columns: number): HTMLButtonElement {
    const button = this.hostDocument.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.setAttribute('aria-label', actionLabel(action));
    const size = index === 0 ? 64 : 44;
    const icon = this.hostDocument.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    const name = actionIcon(action, this.inputs.icons);
    const hardDrop =
      name === 'down' || iconForWords(actionLabel(action)) === 'down'
        ? Object.keys(this.inputs.actions).find(
            (candidate) =>
              this.inputs.actions[candidate] === 'button' &&
              (actionIcon(candidate, this.inputs.icons) === 'hard-drop' ||
                iconForWords(actionLabel(candidate)) === 'hard-drop'),
          )
        : undefined;
    let pointerId: number | undefined;
    let dropping = false;
    this.buttonResets.push(() => {
      pointerId = undefined;
      dropping = false;
    });
    icon.dataset.icon = name;
    icon.innerHTML = TOUCH_ICON_SVG[name];
    icon.style.display = 'block';
    icon.style.width = `${Math.round(size * 0.5)}px`;
    icon.style.height = `${Math.round(size * 0.5)}px`;
    button.append(icon);
    const inset = (64 - size) / 2;
    Object.assign(button.style, {
      position: 'absolute',
      right: `${EDGE + (index % columns) * BUTTON_PITCH + inset}px`,
      bottom: `${base + Math.floor(index / columns) * BUTTON_PITCH + inset}px`,
      width: `${size}px`,
      height: `${size}px`,
      display: 'grid',
      placeItems: 'center',
      padding: '0',
      color: 'white',
      borderRadius: '50%',
      background: 'rgba(0, 0, 0, 0.35)',
      border: '1px solid rgba(255, 255, 255, 0.6)',
      pointerEvents: 'auto',
      touchAction: 'none',
    });
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (!this.shown(button) || pointerId !== undefined) return;
      pointerId = event.pointerId;
      try {
        button.setPointerCapture?.(event.pointerId);
      } catch {
        // Match the stick fallback for browsers with partial pointer capture.
      }
      this.heldButtons.add(action);
      this.actions[action] = true;
      if (hardDrop && this.layout === 'gameplay') {
        const at = this.now();
        dropping = this.lastDownTap !== undefined && at >= this.lastDownTap && at - this.lastDownTap <= DOUBLE_DROP_MS;
        this.lastDownTap = dropping ? undefined : at;
        if (dropping) {
          this.shortcutDrop = hardDrop;
          this.actions[hardDrop] = true;
        }
      }
      this.startKeepalive();
      this.emit();
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = undefined;
      this.heldButtons.delete(action);
      this.actions[action] = this.shortcutDrop === action;
      if (hardDrop && dropping) {
        this.shortcutDrop = undefined;
        this.actions[hardDrop] = this.heldButtons.has(hardDrop);
      }
      if (event.type === 'pointercancel') this.lastDownTap = undefined;
      dropping = false;
      this.emit();
      this.stopKeepaliveIfIdle();
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    return button;
  }

  private emit(): void {
    if (!this.enabled || this.now() < this.suppressedUntil) return;
    this.options.onFrame({
      playerIndex: this.options.playerIndex,
      tick: Math.max(0, Math.floor(this.now())),
      source: 'touch',
      actions: { ...this.actions },
    });
  }

  private suppress(at: number): void {
    this.deactivate(true);
    this.suppressedUntil = Math.max(this.suppressedUntil, at + 2_000);
    if (this.showTimer) clearTimeout(this.showTimer);
    this.showTimer = setTimeout(() => this.refreshVisibility(), Math.max(0, this.suppressedUntil - this.now()));
    this.refreshVisibility();
  }

  private shown(control: HTMLElement): boolean {
    return this.options.layer.contains(control) && !this.options.layer.hidden && control.style.visibility !== 'hidden';
  }

  private applyLayout(): void {
    for (const control of this.outsideMenu) control.style.visibility = this.layout === 'menu' ? 'hidden' : '';
  }

  private refreshVisibility(): void {
    const hidden =
      !this.enabled ||
      this.loading ||
      this.layout === 'none' ||
      !this.coarsePointer() ||
      this.now() < this.suppressedUntil;
    this.options.layer.hidden = hidden;
    this.options.layer.setAttribute('aria-hidden', String(hidden));
  }

  private startKeepalive(): void {
    if (this.keepaliveTimer) return;
    this.keepaliveTimer = setInterval(() => this.emit(), 250);
  }

  private deactivate(emitReset: boolean): void {
    this.lastDownTap = undefined;
    this.heldButtons.clear();
    this.shortcutDrop = undefined;
    for (const reset of this.buttonResets) reset();
    let active = false;
    for (const [action, value] of Object.entries(this.actions)) {
      if (typeof value === 'boolean') {
        active ||= value;
        this.actions[action] = false;
      } else if (typeof value === 'number') {
        active ||= value !== 0;
        this.actions[action] = 0;
      } else {
        active ||= value.x !== 0 || value.y !== 0;
        this.actions[action] = { x: 0, y: 0 };
      }
    }
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = undefined;
    }
    if (active && emitReset) this.emit();
  }

  private stopKeepaliveIfIdle(): void {
    const active = Object.values(this.actions).some((value) =>
      typeof value === 'boolean' ? value : typeof value === 'number' ? value !== 0 : value.x !== 0 || value.y !== 0,
    );
    if (!active && this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = undefined;
    }
  }

  private readonly onKeydown = () => this.noteKeyboardInput();
  private readonly preventGesture = (event: Event) => event.preventDefault();
}
