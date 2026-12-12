import type { GameManifest } from '@ogm/contracts/game';
import {
  HOST_BUTTONS,
  MAX_PLAYERS,
  type ActionFrame,
  type ActionValue,
  type HostBinding,
  type HostButton,
} from '@ogm/contracts/input';

import type { StandardPad } from './input-profile.js';

export type { StandardPad } from './input-profile.js';

export {
  HOST_BUTTONS,
  hostBindingSchema,
  hostButtonSchema,
  type HostBinding,
  type HostButton,
} from '@ogm/contracts/input';

export type GamepadMapping = Record<string, HostBinding>;
export type ActionKinds = GameManifest['inputs']['actions'];
export type ClaimedPad = { readonly deviceIndex: number; readonly playerIndex: number; readonly id: string };
export type GamepadSystemButton = 'pause' | 'back';
export type PadSnapshot = {
  playerIndex: number;
  deviceIndex: number;
  buttons: number[];
  axes: number[];
  timestamp: number;
};

type FrameCallback = (frame: ActionFrame) => void;
type SnapshotCallback = (snapshot: PadSnapshot) => void;

export interface GamepadPollerOptions {
  getGamepads?: () => readonly (StandardPad | null)[];
  raf?: (callback: FrameRequestCallback) => number;
  cancelRaf?: (handle: number) => void;
  now?: () => number;
  onActivity?: (at: number) => void;
  onConnection?: (pads: readonly ClaimedPad[]) => void;
  onSystemButton?: (button: GamepadSystemButton, playerIndex: number) => void;
}

export const DEFAULT_GAMEPAD_BUTTONS = ['south', 'west', 'east', 'north', 'l1', 'r1'] as const;

const DPAD_BUTTONS = {
  up: HOST_BUTTONS.indexOf('up'),
  down: HOST_BUTTONS.indexOf('down'),
  left: HOST_BUTTONS.indexOf('left'),
  right: HOST_BUTTONS.indexOf('right'),
};
type DpadDirection = keyof typeof DPAD_BUTTONS;
const DPAD_DIRECTIONS = Object.keys(DPAD_BUTTONS) as DpadDirection[];

export function defaultGamepadMapping(actions: ActionKinds): GamepadMapping {
  const mapping: GamepadMapping = Object.create(null) as GamepadMapping;
  const sticks = ['leftStick', 'rightStick'] as const;
  const buttons = DEFAULT_GAMEPAD_BUTTONS;
  let stick = 0;
  let button = 0;
  for (const [action, kind] of Object.entries(actions)) {
    if (kind === 'stick') mapping[action] = sticks[Math.min(stick++, sticks.length - 1)]!;
    else if (kind === 'button') mapping[action] = buttons[Math.min(button++, buttons.length - 1)]!;
  }
  return mapping;
}

export class GamepadPoller {
  lastInputAt = -Infinity;

  private readonly frameCallbacks = new Set<FrameCallback>();
  private readonly snapshotCallbacks = new Set<SnapshotCallback>();
  private readonly claims = new Map<number, ClaimedPad>();
  private readonly systemHeld = new Map<number, Set<HostButton>>();
  private readonly blocked = new Map<number, Map<HostBinding, Set<ActionKinds[string]>>>();
  private readonly previous = new Map<
    number,
    { actions: Record<string, ActionValue>; sentAt: number; heldDpad: DpadDirection[] }
  >();
  private readonly getGamepads: () => readonly (StandardPad | null)[];
  private readonly raf: (callback: FrameRequestCallback) => number;
  private readonly cancelRaf: (handle: number) => void;
  private readonly now: () => number;
  private mapping: GamepadMapping = {};
  private actions: ActionKinds = {};
  private systemButtons: { pause: readonly HostButton[]; back?: HostButton } = { pause: ['start'], back: 'select' };
  private mode: 'play' | 'edit' = 'play';
  private rafHandle: number | undefined;

  constructor(private readonly options: GamepadPollerOptions = {}) {
    this.getGamepads = options.getGamepads ?? (() => navigator.getGamepads?.() ?? []);
    this.raf = options.raf ?? window.requestAnimationFrame.bind(window);
    this.cancelRaf = options.cancelRaf ?? window.cancelAnimationFrame.bind(window);
    this.now = options.now ?? (() => performance.now());
  }

  setMapping(mapping: GamepadMapping | undefined, actions: ActionKinds, contextChanged = false): void {
    const nextMapping = { ...defaultGamepadMapping(actions), ...mapping };
    if (
      !contextChanged &&
      JSON.stringify(this.actions) === JSON.stringify(actions) &&
      JSON.stringify(this.mapping) === JSON.stringify(nextMapping)
    )
      return;
    this.releasePrevious();
    this.actions = actions;
    this.mapping = nextMapping;
  }

  setSystemButtons(spec: { pause: readonly HostButton[]; back?: HostButton }): void {
    this.systemButtons = spec;
  }

  /** Release the previous context before a physical button can acquire a new meaning. */
  private releasePrevious(): void {
    for (const [playerIndex, previous] of this.previous) {
      const neutral = this.neutralActions(previous.actions);
      for (const [action, value] of Object.entries(previous.actions)) {
        const binding = this.mapping[action];
        const kind = this.actions[action];
        if (!binding || !kind) continue;
        if (binding === 'dpad') this.blockDpad(playerIndex, previous.heldDpad);
        else if (this.active(value)) this.blockBinding(playerIndex, binding, kind);
      }
      if (this.mode === 'play') {
        const frame: ActionFrame = {
          playerIndex,
          tick: Math.max(0, Math.floor(this.now())),
          source: 'gamepad',
          cancelPending: true,
          actions: neutral,
        };
        for (const callback of this.frameCallbacks) callback(frame);
      }
    }
    this.previous.clear();
  }

  setMode(mode: 'play' | 'edit'): void {
    if (this.mode === 'play' && mode === 'edit') this.releasePrevious();
    if (this.mode === 'edit' && mode === 'play') {
      const pads = Array.from(this.getGamepads());
      let connectionsChanged = false;
      for (const pad of pads) {
        if (!pad?.connected || this.claims.has(pad.index)) continue;
        const held = Object.entries(this.actions).some(([action, kind]) => {
          const binding = this.mapping[action];
          return binding && this.bindingActive(pad, binding, kind);
        });
        if ((held || this.anyButtonPressed(pad)) && this.claim(pad)) connectionsChanged = true;
      }
      if (connectionsChanged) this.reportConnections();
      for (const { deviceIndex, playerIndex } of this.claims.values()) {
        const pad = pads.find((item) => item?.connected && item.index === deviceIndex);
        if (!pad) continue;
        this.readSystemEdges(pad, playerIndex);
        this.releaseInactiveBindings(pad, playerIndex);
        for (const [action, kind] of Object.entries(this.actions)) {
          const binding = this.mapping[action];
          if (binding === 'dpad') this.blockDpad(playerIndex, this.heldDpadDirections(pad));
          else if (binding && this.bindingActive(pad, binding, kind)) this.blockBinding(playerIndex, binding, kind);
        }
      }
    }
    this.mode = mode;
  }

  onFrame(callback: FrameCallback): () => void {
    this.frameCallbacks.add(callback);
    return () => this.frameCallbacks.delete(callback);
  }

  onPadSnapshot(callback: SnapshotCallback): () => void {
    this.snapshotCallbacks.add(callback);
    return () => this.snapshotCallbacks.delete(callback);
  }

  start(): void {
    if (this.rafHandle !== undefined) return;
    const loop = () => {
      this.poll();
      this.rafHandle = this.raf(loop);
    };
    this.rafHandle = this.raf(loop);
  }

  stop(): void {
    if (this.rafHandle === undefined) return;
    this.cancelRaf(this.rafHandle);
    this.rafHandle = undefined;
  }

  poll(at = this.now()): void {
    const pads = Array.from(this.getGamepads());
    const connected = new Map(pads.flatMap((pad) => (pad?.connected ? [[pad.index, pad.id] as const] : [])));
    let connectionsChanged = false;
    for (const { deviceIndex, playerIndex, id } of this.claims.values()) {
      if (connected.get(deviceIndex) === id) continue;
      const previous = this.previous.get(playerIndex);
      if (this.mode === 'play' && previous) {
        const actions = this.neutralActions(previous.actions);
        if (!this.sameActions(previous.actions, actions)) {
          const frame: ActionFrame = { playerIndex, tick: Math.max(0, Math.floor(at)), source: 'gamepad', actions };
          for (const callback of this.frameCallbacks) callback(frame);
        }
      }
      this.claims.delete(deviceIndex);
      this.systemHeld.delete(deviceIndex);
      this.previous.delete(playerIndex);
      this.blocked.delete(playerIndex);
      connectionsChanged = true;
    }
    for (const pad of pads) {
      if (pad?.connected && !this.claims.has(pad.index) && this.anyButtonPressed(pad) && this.claim(pad)) {
        connectionsChanged = true;
      }
    }
    if (connectionsChanged) this.reportConnections();
    for (const pad of pads) {
      if (!pad?.connected) continue;
      const claim = this.claims.get(pad.index);
      if (!claim) continue;
      const { playerIndex } = claim;
      const snapshot = this.snapshot(pad, playerIndex);
      if (this.anyButtonPressed(pad) || pad.axes.some((value) => Math.abs(value) > 0.15)) {
        this.lastInputAt = at;
        this.options.onActivity?.(at);
      }
      this.readSystemEdges(pad, playerIndex);
      if (this.mode === 'edit') {
        for (const callback of this.snapshotCallbacks) callback(snapshot);
        continue;
      }
      const actions = this.mapActions(pad, playerIndex);
      const previous = this.previous.get(playerIndex);
      // Opposing directions can leave the action vector unchanged while the held buttons change.
      const heldDpad = this.heldDpadDirections(pad);
      if (previous && this.sameActions(previous.actions, actions) && at - previous.sentAt < 250) {
        previous.heldDpad = heldDpad;
        continue;
      }
      this.previous.set(playerIndex, { actions, sentAt: at, heldDpad });
      const frame: ActionFrame = { playerIndex, tick: Math.max(0, Math.floor(at)), source: 'gamepad', actions };
      for (const callback of this.frameCallbacks) callback(frame);
    }
  }

  private claim(pad: StandardPad): boolean {
    const used = new Set([...this.claims.values()].map(({ playerIndex }) => playerIndex));
    for (let playerIndex = 0; playerIndex < MAX_PLAYERS; playerIndex += 1) {
      if (!used.has(playerIndex)) {
        this.claims.set(pad.index, { deviceIndex: pad.index, playerIndex, id: pad.id });
        return true;
      }
    }
    return false;
  }

  private reportConnections(): void {
    this.options.onConnection?.([...this.claims.values()]);
  }

  private readSystemEdges(pad: StandardPad, playerIndex: number): void {
    const receive = this.options.onSystemButton;
    if (!receive) return;
    const { pause, back } = this.systemButtons;
    const previous = this.systemHeld.get(pad.index);
    const held = new Set(
      [...pause, ...(back ? [back] : [])].filter((button) => pad.buttons[HOST_BUTTONS.indexOf(button)]?.pressed),
    );
    this.systemHeld.set(pad.index, held);
    if (this.mode !== 'play') return;
    if (pause.some((button) => held.has(button) && !previous?.has(button))) {
      receive('pause', playerIndex);
    } else if (back && held.has(back) && !previous?.has(back) && !Object.values(this.mapping).includes(back)) {
      receive('back', playerIndex);
    }
  }

  private mapActions(pad: StandardPad, playerIndex: number): Record<string, ActionValue> {
    const values: Record<string, ActionValue> = Object.create(null) as Record<string, ActionValue>;
    this.releaseInactiveBindings(pad, playerIndex);
    const blocked = this.blocked.get(playerIndex);
    for (const [action, kind] of Object.entries(this.actions)) {
      const binding = this.mapping[action];
      if (!binding) continue;
      if (this.options.onSystemButton && this.systemButtons.pause.some((button) => button === binding)) continue;
      const value = this.readBinding(pad, binding, kind, blocked);
      if (blocked?.has(binding)) {
        values[action] = this.neutralActions({ [action]: value })[action]!;
      } else values[action] = value;
    }
    return values;
  }

  private releaseInactiveBindings(pad: StandardPad, playerIndex: number): void {
    const blocked = this.blocked.get(playerIndex);
    for (const [binding, kinds] of blocked ?? []) {
      const previousActive = [...kinds].some((kind) => this.bindingActive(pad, binding, kind));
      const currentActive = Object.entries(this.actions).some(
        ([action, kind]) => this.mapping[action] === binding && this.bindingActive(pad, binding, kind),
      );
      if (!previousActive && !currentActive) blocked!.delete(binding);
    }
  }

  private blockBinding(playerIndex: number, binding: HostBinding, kind: ActionKinds[string]): void {
    const blocked = this.blocked.get(playerIndex) ?? new Map<HostBinding, Set<ActionKinds[string]>>();
    const kinds = blocked.get(binding) ?? new Set<ActionKinds[string]>();
    kinds.add(kind);
    blocked.set(binding, kinds);
    this.blocked.set(playerIndex, blocked);
  }

  private blockDpad(playerIndex: number, held: DpadDirection[]): void {
    for (const direction of held) this.blockBinding(playerIndex, direction, 'button');
  }

  private heldDpadDirections(pad: StandardPad): DpadDirection[] {
    return DPAD_DIRECTIONS.filter((direction) => this.dpadDirectionActive(pad, direction));
  }

  private dpadDirectionActive(pad: StandardPad, direction: DpadDirection): boolean {
    const button = pad.buttons[DPAD_BUTTONS[direction]];
    return button !== undefined && (button.pressed || button.value !== 0);
  }

  private bindingActive(pad: StandardPad, binding: HostBinding, kind: ActionKinds[string]): boolean {
    if (binding === 'dpad') return DPAD_DIRECTIONS.some((direction) => this.dpadDirectionActive(pad, direction));
    if (Object.hasOwn(DPAD_BUTTONS, binding)) return this.dpadDirectionActive(pad, binding as DpadDirection);
    return this.active(this.readBinding(pad, binding, kind));
  }

  private active(value: ActionValue): boolean {
    return typeof value === 'boolean'
      ? value
      : typeof value === 'number'
        ? value !== 0
        : value.x !== 0 || value.y !== 0;
  }

  private readBinding(
    pad: StandardPad,
    binding: HostBinding,
    kind: ActionKinds[string],
    blocked?: ReadonlyMap<HostBinding, unknown>,
  ): ActionValue {
    if (binding === 'leftStick' || binding === 'rightStick') {
      const offset = binding === 'leftStick' ? 0 : 2;
      const x = this.deadZone(pad.axes[offset] ?? 0);
      const y = this.deadZone(pad.axes[offset + 1] ?? 0);
      return kind === 'axis' ? x : { x, y };
    }
    if (binding === 'dpad') {
      const pressed = (direction: DpadDirection) =>
        Number(!blocked?.has(direction) && (pad.buttons[DPAD_BUTTONS[direction]]?.pressed ?? false));
      return {
        x: pressed('right') - pressed('left'),
        y: pressed('down') - pressed('up'),
      };
    }
    const button = pad.buttons[HOST_BUTTONS.indexOf(binding)];
    return kind === 'axis' ? (button?.value ?? 0) : (button?.pressed ?? false);
  }

  private snapshot(pad: StandardPad, playerIndex: number): PadSnapshot {
    return {
      playerIndex,
      deviceIndex: pad.index,
      buttons: pad.buttons.map((button) => button.value),
      axes: [...pad.axes],
      timestamp: pad.timestamp,
    };
  }

  private anyButtonPressed(pad: StandardPad): boolean {
    return pad.buttons.some((button) => button.pressed || button.value > 0.5);
  }

  private deadZone(value: number): number {
    return Math.abs(value) < 0.15 ? 0 : value;
  }

  private sameActions(left: Record<string, ActionValue>, right: Record<string, ActionValue>): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  private neutralActions(actions: Record<string, ActionValue>): Record<string, ActionValue> {
    return Object.fromEntries(
      Object.entries(actions).map(([action, value]) => [
        action,
        typeof value === 'boolean' ? false : typeof value === 'number' ? 0 : { x: 0, y: 0 },
      ]),
    );
  }
}
