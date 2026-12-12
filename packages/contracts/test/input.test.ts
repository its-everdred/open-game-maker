import { describe, expect, it } from 'vitest';

import { gameManifestSchema } from '../src/game.js';
import {
  actionFrameSchema,
  controlSetSchema,
  hostControlSetSchema,
  rigInputMappingSchema,
  viewIdSchema,
} from '../src/input.js';
import { loadJson } from './helpers.js';
import { emittedValidator } from './json-schema.js';

const inputJson = emittedValidator('input.v1');
const frame = () => loadJson<Record<string, unknown>>('fixtures/input.v1.json');

describe('input contract', () => {
  it('accepts the golden frame with a stick, a button and an axis', () => {
    expect(actionFrameSchema.parse(frame()).actions).toEqual({ move: { x: 0.3, y: -1 }, jump: true, throttle: 0.5 });
    expect(inputJson(frame())).toBe(true);
  });

  it('rejects a ninth player (rooms cap at 8)', () => {
    const doc = { ...frame(), playerIndex: 8 };
    expect(actionFrameSchema.safeParse(doc).error?.issues[0]?.path).toEqual(['playerIndex']);
    expect(inputJson(doc)).toBe(false);
  });

  it('rejects more than 32 actions in one frame', () => {
    const actions = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`a${i}`, true]));
    expect(actionFrameSchema.safeParse({ ...frame(), actions }).success).toBe(false);
    delete actions.a32;
    expect(actionFrameSchema.safeParse({ ...frame(), actions }).success).toBe(true);
  });

  it('validates optional pointer button mappings', () => {
    const mapping = { keyboard: {}, touch: 'stick', gamepad: {}, pointerLock: false };
    expect(rigInputMappingSchema.safeParse({ ...mapping, pointer: { buttons: { '0': 'attack' } } }).success).toBe(true);
    expect(rigInputMappingSchema.safeParse({ ...mapping, pointer: { buttons: { '0': 1 } } }).success).toBe(false);
    expect(rigInputMappingSchema.safeParse(mapping).success).toBe(true);
  });

  const pointer = { position: 'position', primary: 'primary', secondary: 'secondary', drag: 'drag', zoom: 'zoom' };
  const pointerSet = { layout: 'tap', kind: 'pointer', pointer, buttons: [] } as const;

  it('accepts an opt-in pointer set on the backwards-compatible tap layout', () => {
    expect(controlSetSchema.parse(pointerSet)).toEqual(pointerSet);
    expect(hostControlSetSchema.parse(pointerSet)).toEqual(pointerSet);
    expect(hostControlSetSchema.parse({ layout: 'tap', buttons: [], futureControl: true })).toMatchObject({
      layout: 'tap',
      futureControl: true,
    });
    expect(controlSetSchema.safeParse({ ...pointerSet, layout: 'stick' }).success).toBe(false);
    expect(controlSetSchema.safeParse({ ...pointerSet, pointer: { ...pointer, drag: pointer.primary } }).success).toBe(
      false,
    );
    expect(controlSetSchema.safeParse({ ...pointerSet, pointer: undefined }).success).toBe(false);
    expect(controlSetSchema.safeParse({ ...pointerSet, kind: undefined }).success).toBe(false);
  });

  it('validates pointer action kinds and names against the manifest', () => {
    const manifest = loadJson<Record<string, unknown>>('fixtures/game.v1.json');
    const actions = { position: 'stick', primary: 'button', secondary: 'button', drag: 'button', zoom: 'axis' };
    const controls = { gameplay: pointerSet };
    expect(gameManifestSchema.safeParse({ ...manifest, inputs: { controls, actions } }).success).toBe(true);
    expect(
      gameManifestSchema.safeParse({ ...manifest, inputs: { controls, actions: { ...actions, zoom: 'stick' } } }).error
        ?.issues[0]?.path,
    ).toEqual(['inputs', 'controls', 'gameplay', 'pointer', 'zoom']);
    const withoutDrag: Record<string, string> = { ...actions };
    delete withoutDrag.drag;
    expect(gameManifestSchema.safeParse({ ...manifest, inputs: { controls, actions: withoutDrag } }).success).toBe(
      false,
    );
  });

  it('rejects unknown sources and views', () => {
    expect(actionFrameSchema.safeParse({ ...frame(), source: 'voice' }).success).toBe(false);
    expect(viewIdSchema.options).toEqual(['iso', 'topdown', 'side', 'follow', 'fps', 'orbit', 'fixed']);
  });
});
