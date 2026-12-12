import type { HostInputPayload } from '@ogm/contracts/bridge';
import type { ControlGlyph, GameManifest } from '@ogm/contracts/game';
import { HOST_BUTTONS } from '@ogm/contracts/host-buttons';
import type { ActionFrame, ControlsLayout } from '@ogm/contracts/input';
import { actionIcon, controlGlyphSvg } from '@ogm/contracts/touch-icons';

export type ActionKinds = GameManifest['inputs']['actions'];
export type MenuBindings = { stick?: string; confirm?: string; back?: string };
type Listener = (frame: ActionFrame, kinds: ActionKinds, act: boolean, bindings?: MenuBindings) => void;

// boot feeds every host input frame here; `act` is false while the game is paused under the host's own dialog.
let kinds: ActionKinds = {};
let inputs: GameManifest['inputs'] | undefined;
let bindings: MenuBindings | undefined;
let hostInput: HostInputPayload | undefined;
let layoutName: ControlsLayout = 'gameplay';
const listeners = new Set<Listener>();

export function setMenuActionKinds(next: ActionKinds): void {
  kinds = { ...next };
  inputs = undefined;
  bindings = undefined;
  hostInput = undefined;
}

export function setMenuControlInputs(next: GameManifest['inputs']): void {
  inputs = next;
  kinds = { ...next.actions };
  hostInput = undefined;
  setMenuControlLayout('gameplay');
}

export function setMenuControlLayout(layout: ControlsLayout): void {
  layoutName = layout;
  const sets = inputs?.controls;
  const set = sets && Object.hasOwn(sets, layout) ? sets[layout] : undefined;
  if (!set) {
    bindings = sets ? {} : undefined;
    return;
  }
  const confirm = set.buttons.find((button) => button.icon === 'confirm')?.action ?? set.buttons[0]?.action;
  const back = set.buttons.find((button) => button.icon === 'back')?.action;
  bindings = { stick: set.stick, confirm, back };
}

export function setHostInput(next: HostInputPayload): void {
  hostInput = next;
}

export function getHostInput(): HostInputPayload | undefined {
  return hostInput;
}

export function deliverMenuFrame(frame: ActionFrame, act = true): void {
  let menuBindings = bindings;
  // Touch buttons still have the actions the displayed control set declares.
  if (hostInput && frame.source === 'gamepad') {
    const stick = bindings?.stick ?? Object.keys(hostInput.bindings).find((action) => kinds[action] === 'stick');
    menuBindings = { stick, confirm: hostInput.menu.confirm, back: hostInput.menu.back };
  }
  for (const listener of listeners) listener(frame, kinds, act, menuBindings);
}

export function onMenuFrame(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The icon the host overlay draws for an action: the current set's button, then any set's, then the manifest's map. */
export function controlGlyph(action: string): ControlGlyph {
  const sets = inputs?.controls ?? {};
  const current = Object.hasOwn(sets, layoutName) ? [sets[layoutName]!] : [];
  const icon =
    [...current, ...Object.values(sets)].flatMap((set) => set.buttons).find((button) => button.action === action)
      ?.icon ?? actionIcon(action, inputs?.icons);
  const input = getHostInput();
  const binding = input && Object.hasOwn(input.bindings, action) ? input.bindings[action] : undefined;
  const position = HOST_BUTTONS.find((button) => button === binding);
  return {
    icon,
    svg: controlGlyphSvg(icon, input?.modality === 'pad' ? binding : undefined),
    ...(position ? { button: { position } } : {}),
  };
}

/** The newest open menu, unless it is the game's root screen: what the host Back must cover by default. */
export type BackScreen = { onBack?: () => void };
let backScreen: BackScreen | undefined;
const backScreenListeners = new Set<() => void>();

export function setBackScreen(next: BackScreen | undefined): void {
  if (next === backScreen) return;
  backScreen = next;
  for (const listener of backScreenListeners) listener();
}

export function currentBackScreen(): BackScreen | undefined {
  return backScreen;
}

export function onBackScreen(listener: () => void): () => void {
  backScreenListeners.add(listener);
  return () => backScreenListeners.delete(listener);
}
