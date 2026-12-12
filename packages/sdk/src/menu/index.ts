import type { ActionFrame, ActionValue } from '@ogm/contracts/input';

import type { MiniCanvas } from '../mini/index.js';
import { createCanvasRenderer } from './canvas.js';
import { createDomItemsRenderer, createDomRenderer, installDomFocusStyle } from './dom.js';
import {
  onMenuFrame,
  setBackScreen,
  type ActionKinds,
  type MenuBindings,
} from './host-frames.js';
import type { MenuRenderer } from './renderer.js';

export type MenuDirection = 'up' | 'down' | 'left' | 'right';

interface MenuScreenOptions {
  /** The pad's back button, Escape and host Back leave this menu. Without it host Back reloads the game. */
  onBack?: () => void;
  /** The title, main menu or a choice inside live play: no host Back, which would otherwise end the run. */
  rootScreen?: boolean;
}

export interface MenuOptions extends MenuScreenOptions {
  /** The menu's container; its visible buttons, links, fields and `[data-gm-menu-item]` elements are navigable. */
  root: HTMLElement;
  /** Focused first. Defaults to `[data-gm-primary]` inside the root, else the first item. */
  initial?: HTMLElement | null;
}

export interface MenuItem {
  readonly label: string;
  readonly onSelect: () => void;
  /** Focused first, if enabled. */
  readonly primary?: boolean;
  readonly disabled?: boolean;
}

export interface DeclarativeMenuOptions extends MenuScreenOptions {
  /** A DOM container or a host canvas reserved for the menu. Open canvas menus with the default transform and a registered bitmap font on Mini. */
  root: HTMLElement | MiniCanvas;
  /** Ordered, distinct item objects with single-line labels. Labels and disabled flags are captured when the menu opens. */
  items: readonly MenuItem[];
  title?: string;
}

export interface Menu<Item = HTMLElement> {
  readonly focused: Item | undefined;
  focus(item: Item): void;
  dispose(): void;
}

const STICK_THRESHOLD = 0.5;
// Older hosts bind the first declared button to south and the third to east.
const CONFIRM_BUTTON = 0;
const BACK_BUTTON = 2;

type Edge = { confirm: boolean; back: boolean; direction: MenuDirection | null };


interface MenuLayer {
  readonly options: MenuScreenOptions;
  readonly dom: boolean;
  show(): void;
  hide(): void;
  move(direction: MenuDirection): void;
  confirm(): void;
  back(): void;
}

class MenuImpl<Item> implements Menu<Item>, MenuLayer {
  current: Item | undefined;

  constructor(
    readonly options: MenuScreenOptions,
    readonly renderer: MenuRenderer<Item>,
    readonly initial?: Item | null,
  ) {}

  get dom(): boolean {
    return this.renderer.dom;
  }

  get focused(): Item | undefined {
    return this.current;
  }

  focus(item: Item): void {
    if (this.renderer.canFocus?.(item) === false) return;
    this.select(item);
  }

  syncNativeFocus(item: Item): void {
    if (stack.at(-1) === this && this.current !== item) this.select(item);
  }

  private select(item: Item): void {
    const previous = this.current;
    this.current = item;
    if (stack.at(-1) !== this) return;
    if (previous !== undefined && previous !== item) this.renderer.hide?.(previous);
    this.renderer.show(item);
  }

  /** The focused item, re-picked when the game removed or hid it. */
  active(): Item | undefined {
    const items = this.renderer.items();
    if (this.current !== undefined && items.includes(this.current)) return this.current;
    const initial = [this.initial, this.renderer.primary(items)].find((item) => item != null && items.includes(item));
    const next = initial ?? items[0];
    if (next !== undefined) this.select(next);
    return next;
  }

  move(direction: MenuDirection): void {
    const from = this.active();
    if (from === undefined) return;
    const next = nearest(from, this.renderer.items(), direction, this.renderer);
    if (next !== undefined) this.select(next);
  }

  confirm(): void {
    const item = this.active();
    if (item !== undefined) this.renderer.activate(item);
  }

  back(): void {
    this.options.onBack?.();
  }

  show(): void {
    this.renderer.setVisible?.(true);
    if (this.current !== undefined) this.renderer.show(this.current);
    else if (this.active() === undefined) this.renderer.show(undefined);
  }

  hide(): void {
    if (this.current !== undefined) this.renderer.hide?.(this.current);
    this.renderer.setVisible?.(false);
  }

  dispose(): void {
    const index = stack.indexOf(this);
    if (index < 0) return;
    const visible = index === stack.length - 1;
    if (visible) this.hide();
    stack.splice(index, 1);
    this.renderer.dispose?.();
    if (visible) {
      syncDomInput();
      stack.at(-1)?.show();
    }
    reportBackScreen();
  }
}

/** The closest item in that direction; list order when there is no layout (a headless DOM). */
function nearest<Item>(
  from: Item,
  items: Item[],
  direction: MenuDirection,
  renderer: MenuRenderer<Item>,
): Item | undefined {
  const origin = renderer.center(from);
  const others = items.filter((item) => item !== from);
  if (origin.empty && others.every((item) => renderer.center(item).empty)) {
    const index = items.indexOf(from);
    return items[direction === 'down' || direction === 'right' ? index + 1 : index - 1];
  }
  let best: Item | undefined;
  let bestScore = Infinity;
  for (const item of others) {
    const point = renderer.center(item);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const along = direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
    const across = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 0) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

function directionOf(x: number, y: number): MenuDirection | null {
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK_THRESHOLD) return null;
  // Host sticks and pads report y growing downward.
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

const stack: MenuLayer[] = [];

function reportBackScreen(): void {
  const options = stack.at(-1)?.options;
  setBackScreen(options && !options.rootScreen ? options : undefined);
}
const edges = new Map<string, Edge>();
let cleanup: (() => void) | undefined;
/**
 * Record one sampled state from a controller and act on what changed since its last sample. Held state is recorded
 * with no menu open too, so a button still held from gameplay or from the press that closed the last menu does not
 * press the next one.
 */
function apply(key: string, next: Edge, act: boolean): void {
  const previous = edges.get(key) ?? { confirm: false, back: false, direction: null };
  edges.set(key, next);
  const menu = stack.at(-1);
  if (!menu || !act) return;
  // An action may close this menu or open another. That menu must wait for a new press.
  if (next.confirm && !previous.confirm) menu.confirm();
  else if (next.back && !previous.back) menu.back();
  else if (next.direction && next.direction !== previous.direction) menu.move(next.direction);
}

function pressed(value: ActionValue | undefined): boolean {
  return value === true || (typeof value === 'number' && value > STICK_THRESHOLD);
}

function onHostFrame(frame: ActionFrame, kinds: ActionKinds, act: boolean, bindings?: MenuBindings): void {
  if (frame.source !== 'touch' && frame.source !== 'gamepad') return;
  const buttons = Object.keys(kinds).filter((action) => kinds[action] === 'button');
  const stick = bindings ? bindings.stick : Object.keys(kinds).find((action) => kinds[action] === 'stick');
  const vector = stick ? frame.actions[stick] : undefined;
  apply(
    `${frame.source}:${frame.playerIndex}`,
    {
      confirm: pressed(frame.actions[(bindings ? bindings.confirm : buttons[CONFIRM_BUTTON]) ?? '']),
      back: pressed(frame.actions[(bindings ? bindings.back : buttons[BACK_BUTTON]) ?? '']),
      direction: typeof vector === 'object' ? directionOf(vector.x, vector.y) : null,
    },
    act,
  );
}

onMenuFrame(onHostFrame);

const KEY_DIRECTIONS: Record<string, MenuDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

function onKeyDown(event: KeyboardEvent): void {
  const menu = stack.at(-1);
  if (!menu) return;
  if (event.code === 'Escape') {
    if (!menu.options.onBack) return;
    event.preventDefault();
    if (!event.repeat) menu.back();
    return;
  }
  if (typing(event.target)) return;
  const direction = KEY_DIRECTIONS[event.code];
  if (direction) {
    event.preventDefault();
    menu.move(direction);
  } else if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
    // Stops the browser's own click on the focused button, which would activate it a second time.
    event.preventDefault();
    if (!event.repeat) menu.confirm();
  }
}

function onKeyUp(event: KeyboardEvent): void {
  if (stack.length && event.code === 'Space' && !typing(event.target)) event.preventDefault();
}

function installDomInput(): void {
  installDomFocusStyle();
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  cleanup = () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
  };
}

function syncDomInput(): void {
  if (!stack.length) {
    cleanup?.();
    cleanup = undefined;
  } else if (stack.at(-1)?.dom && !cleanup) {
    installDomInput();
  }
}

function open<Item>(menu: MenuImpl<Item>): Menu<Item> {
  const previous = stack.at(-1);
  previous?.hide();
  stack.push(menu);
  try {
    syncDomInput();
    menu.show();
  } catch (error) {
    menu.dispose();
    throw error;
  }
  reportBackScreen();
  return menu;
}

/** Create a menu from one action list on a DOM container or a Mini canvas. */
export function createMenu(options: DeclarativeMenuOptions): Menu<MenuItem>;
/** Make existing DOM controls playable with the on-screen controller, keyboard and gamepad. */
export function createMenu(options: MenuOptions): Menu;
export function createMenu(options: DeclarativeMenuOptions | MenuOptions): Menu<MenuItem> | Menu {
  if ('items' in options) {
    const { root, title } = options;
    const items = [...options.items];
    if (new Set(items).size !== items.length) throw new TypeError('createMenu requires unique item objects');
    if ('getContext' in root) return open(new MenuImpl(options, createCanvasRenderer(root, items, title)));
    const renderer = createDomItemsRenderer(root, items, (item) => menu.syncNativeFocus(item), title);
    const menu = new MenuImpl(options, renderer);
    return open(menu);
  }
  return open(new MenuImpl(options, createDomRenderer(options.root), options.initial));
}
