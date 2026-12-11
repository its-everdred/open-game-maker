import type { ActionFrame, ActionValue, GameManifest } from '@ogm/contracts';

export type ExternalInputBinding = (value: ActionValue, playerIndex: number) => void;

/** Input supplied by an integration, after it has disabled the game's native keyboard and pad readers. */
export interface ExternalInput {
  bindings: Record<string, ExternalInputBinding>;
  /** Disable duplicate native readers before the game starts; return a function that restores them. */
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
    if (action !== input.pauseAction && typeof input.bindings[action] !== 'function')
      throw new Error(`Missing external input binding for ${action}`);
  }
  for (const action of Object.keys(input.bindings)) {
    if (!(action in actions)) throw new Error(`Undeclared external input binding ${action}`);
  }
  const values = new Map<number, Map<string, ActionValue>>();
  let pauseHeld = false;
  return {
    accept(frame: ActionFrame): void {
      const previous = values.get(frame.playerIndex) ?? new Map<string, ActionValue>();
      values.set(frame.playerIndex, previous);
      for (const [name, type] of Object.entries(actions)) {
        const value = frame.actions[name] ?? zero(type);
        if (name === input.pauseAction && requestPause) {
          if (frame.playerIndex === localPlayer()) {
            const held = value === true || (typeof value === 'number' && value > 0.5);
            if (held && !pauseHeld) requestPause();
            pauseHeld = held;
          }
          continue;
        }
        const binding = input.bindings[name];
        if (binding && !same(previous.get(name) ?? zero(type), value)) {
          previous.set(name, structuredClone(value));
          binding(value, frame.playerIndex);
        }
      }
    },
    release(): void {
      values.clear();
      input.release();
    },
  };
}
