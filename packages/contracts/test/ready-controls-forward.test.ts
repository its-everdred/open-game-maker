import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { gameToHostSchema } from '../src/bridge.js';
import { gameManifestSchema } from '../src/game.js';
import { unknownControlKeys } from '../src/input.js';
import { emittedValidator } from './json-schema.js';

/*
 * Game publishes are unlimited but the web app deploys rarely, so a game can declare control keys the deployed app
 * predates. On 2026-12-10 Goblin Cellar's `position`/`dragStick` buttons made the prod app reject the whole ready
 * message and every player saw "Try again" (core #2352). The host must play such a game; builds stay strict.
 */
const ready = JSON.parse(readFileSync(new URL('../fixtures/bridge-ready.v1.json', import.meta.url), 'utf8')) as {
  payload: { manifest: Record<string, unknown> };
};

function readyWith(button: Record<string, unknown>, set: Record<string, unknown> = {}) {
  const manifest = {
    ...ready.payload.manifest,
    inputs: {
      actions: { move: 'stick', block: 'button' },
      controls: {
        gameplay: {
          layout: 'stick',
          stick: 'move',
          ...set,
          buttons: [{ action: 'block', icon: 'block', label: 'Block', behavior: 'hold', ...button }],
        },
      },
    },
  };
  return { ...ready, payload: { ...ready.payload, manifest } };
}

const bridgeJson = emittedValidator('bridge.v1');

describe('ready manifest from a game built on a newer core', () => {
  it('accepts control set and button keys the host does not know', () => {
    const message = readyWith({ grip: 'north', later: { any: 1 } }, { haptic: 'strong' });
    expect(gameToHostSchema.safeParse(message).success).toBe(true);
    expect(bridgeJson(message)).toBe(true);
  });

  it('still rejects a wrong type on a key the host knows', () => {
    expect(gameToHostSchema.safeParse(readyWith({ behavior: 'double-tap' })).success).toBe(false);
    expect(gameToHostSchema.safeParse(readyWith({ side: 3 })).success).toBe(false);
    expect(gameToHostSchema.safeParse(readyWith({}, { layout: 'wheel' })).success).toBe(false);
    expect(bridgeJson(readyWith({ behavior: 'double-tap' }))).toBe(false);
  });

  it('keeps the build-time manifest strict, so a misspelt key fails the build', () => {
    const { manifest } = readyWith({ dragstick: 'move' }).payload;
    expect(gameManifestSchema.safeParse(manifest).success).toBe(false);
  });

  it('names each ignored key so the app can note it', () => {
    const { manifest } = readyWith({ grip: 'north' }, { haptic: 'strong' }).payload;
    const controls = (m: Record<string, unknown>) => (m.inputs as { controls: Record<string, unknown> }).controls;
    expect(unknownControlKeys(controls(manifest))).toEqual(['gameplay.haptic', 'gameplay.buttons[0].grip']);
    const known = readyWith({ side: 'left', position: 'bottom-center', dragStick: 'move' }).payload.manifest;
    expect(unknownControlKeys(controls(known))).toEqual([]);
    expect(unknownControlKeys(undefined)).toEqual([]);
  });
});
