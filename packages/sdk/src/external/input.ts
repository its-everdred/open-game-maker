import type { ActionFrame, ActionValue, GameManifest } from '@ogm/contracts';

export type ExternalInputBinding = (value: ActionValue, playerIndex: number) => void;

/** Input supplied by an integration, after it has disabled the game's native keyboard and pad readers. */
export interface ExternalInput {
  bindings: Record<string, ExternalInputBinding>;
  /** Disable native keyboard/gamepad readers and hide the game's controller overlay; restore them on disposal. */
  disableNativeReaders(): () => void;
  /** Release any held engine input when the host pauses or the game is disposed. */
  release(): void;
  /** A declared button action reserved for the host pause menu when available. */
  pauseAction?: string;
}

function zero(type: GameManifest['inputs']['actions'][string]): ActionValue {
  if (type === 'button') return false;
  if (type === 'axis') return 0;
  return { x: 0, y: 0 };
}

function same(a: ActionValue | undefined, b: ActionValue): boolean {
  if (typeof a !== 'object' || typeof b !== 'object') return a === b;
  return a.x === b.x && a.y === b.y;
}

export function createExternalInput(
  manifest: GameManifest,
  input: ExternalInput,
  requestPause: (() => void) | undefined,
  localPlayer: () => number,
) {
  const actions = manifest.inputs.actions;
  if (input.pauseAction && actions[input.pauseAction] !== 'button')
    throw new Error('The external pause action must be a declared button');
  for (const action of Object.keys(actions)) {
    if (typeof input.bindings[action] !== 'function') throw new Error(`Missing external input binding for ${action}`);
  }
  for (const action of Object.keys(input.bindings)) {
    if (!(action in actions)) throw new Error(`Undeclared external input binding ${action}`);
  }
  const values = new Map<number, Map<string, ActionValue>>();
  let pauseHeld = false;
  let pauseSource: ActionFrame['source'] | undefined;
  let pulseTicks = 0;
  let pulsePlayer = 0;
  const endPulse = () => {
    if (pulseTicks && input.pauseAction) input.bindings[input.pauseAction]?.(false, pulsePlayer);
    pulseTicks = 0;
  };
  return {
    accept(frame: ActionFrame): void {
      const previous = values.get(frame.playerIndex) ?? new Map<string, ActionValue>();
      values.set(frame.playerIndex, previous);
      for (const [name, type] of Object.entries(actions)) {
        const present = Object.hasOwn(frame.actions, name);
        const value = frame.actions[name] ?? zero(type);
        if (name === input.pauseAction && requestPause) {
          if (frame.playerIndex === localPlayer()) {
            const held = value === true || (typeof value === 'number' && value > 0.5);
            if (held && !pauseHeld) {
              pauseHeld = true;
              pauseSource = frame.source;
              requestPause();
            } else if (!held && present) pauseHeld = false;
          }
          continue;
        }
        const binding = input.bindings[name];
        const pointerDelta = name === 'look' && frame.source === 'pointer' && !same(value, zero(type));
        if (binding && (pointerDelta || !same(previous.get(name) ?? zero(type), value))) {
          previous.set(name, structuredClone(value));
          binding(value, frame.playerIndex);
        }
      }
    },
    observePaused(frame: ActionFrame): void {
      if (frame.playerIndex !== localPlayer() || !input.pauseAction || frame.source !== 'gamepad') return;
      const value = frame.actions[input.pauseAction];
      if (value === undefined) return;
      pauseHeld = value === true || (typeof value === 'number' && value > 0.5);
      pauseSource = 'gamepad';
    },
    observeKeyboard(held: boolean): void {
      if (held) {
        pauseHeld = true;
        pauseSource = 'keyboard';
      } else if (pauseSource !== 'gamepad') pauseHeld = false;
    },
    step(): void {
      if (pulseTicks && --pulseTicks === 0 && input.pauseAction)
        input.bindings[input.pauseAction]?.(false, pulsePlayer);
    },
    menuResume(): void {
      if (!requestPause || !input.pauseAction) return;
      endPulse();
      pulsePlayer = localPlayer();
      input.bindings[input.pauseAction]?.(true, pulsePlayer);
      pulseTicks = 6;
    },
    release(): void {
      endPulse();
      values.clear();
      input.release();
    },
  };
}
