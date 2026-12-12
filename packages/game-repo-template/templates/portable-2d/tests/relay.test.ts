import { describe, expect, it } from 'vitest';

import { initialRelay, relayScore, restoreRelay, stepRelay, type Move } from '../src/sim/relay.js';

describe('Latchlight relay', () => {
  it('lights the original circuit in order and scores the route once', () => {
    const route = ['right', 'pulse', 'right', 'pulse', 'down', 'pulse'] satisfies Move[];
    const finished = route.reduce(stepRelay, initialRelay('run'));
    expect(finished).toEqual({ x: 2, y: 1, lit: 3, moves: 3, stage: 'result' });
    expect(relayScore(finished)).toBe(285);
    expect(stepRelay(finished, 'pulse')).toBe(finished);
  });

  it('ignores an incorrect relay and the edge of the play area', () => {
    const state = { ...initialRelay('run'), x: 2 };
    expect(stepRelay(state, 'pulse')).toBe(state);
    expect(stepRelay(state, 'up')).toBe(state);
    expect(stepRelay(initialRelay(), 'right')).toEqual(initialRelay());
  });

  it('restores all progress from serialized data and rejects inconsistent slots', () => {
    const state = stepRelay(stepRelay(initialRelay('run'), 'right'), 'pulse');
    expect(restoreRelay(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(restoreRelay({ ...state, stage: 'result' })).toEqual(initialRelay());
    expect(restoreRelay({ ...state, moves: Infinity })).toEqual(initialRelay());
  });
});
