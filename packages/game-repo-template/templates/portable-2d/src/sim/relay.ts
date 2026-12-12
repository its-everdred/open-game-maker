export const GRID_WIDTH = 6;
export const GRID_HEIGHT = 5;
export const RELAYS = [
  { x: 1, y: 0 },
  { x: 2, y: 0 },
  { x: 2, y: 1 },
] as const;

export type Direction = 'up' | 'right' | 'down' | 'left';
export type Move = Direction | 'pulse';
export type RelayState = {
  x: number;
  y: number;
  lit: number;
  moves: number;
  stage: 'title' | 'run' | 'result';
};

const directions: Record<Direction, readonly [number, number]> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

export function initialRelay(stage: RelayState['stage'] = 'title'): RelayState {
  return { x: 0, y: 0, lit: 0, moves: 0, stage };
}

export function stepRelay(state: RelayState, move: Move): RelayState {
  if (state.stage !== 'run') return state;
  if (move === 'pulse') {
    const next = RELAYS[state.lit];
    if (!next || state.x !== next.x || state.y !== next.y) return state;
    const lit = state.lit + 1;
    return { ...state, lit, stage: lit === RELAYS.length ? 'result' : 'run' };
  }
  const [dx, dy] = directions[move];
  const x = state.x + dx;
  const y = state.y + dy;
  if (x < 0 || x >= GRID_WIDTH || y < 0 || y >= GRID_HEIGHT) return state;
  return { ...state, x, y, moves: Math.min(10_000, state.moves + 1) };
}

export function relayScore(state: RelayState): number {
  return state.stage === 'result' ? Math.max(0, state.lit * 100 - state.moves * 5) : 0;
}

export function restoreRelay(value: unknown): RelayState {
  if (typeof value !== 'object' || value === null) return initialRelay();
  const { x, y, lit, moves, stage } = value as Partial<RelayState>;
  if (
    typeof x !== 'number' ||
    !Number.isInteger(x) ||
    x < 0 ||
    x >= GRID_WIDTH ||
    typeof y !== 'number' ||
    !Number.isInteger(y) ||
    y < 0 ||
    y >= GRID_HEIGHT ||
    typeof lit !== 'number' ||
    !Number.isInteger(lit) ||
    lit < 0 ||
    lit > RELAYS.length ||
    typeof moves !== 'number' ||
    !Number.isInteger(moves) ||
    moves < 0 ||
    moves > 10_000 ||
    (stage !== 'title' && stage !== 'run' && stage !== 'result') ||
    (stage === 'result') !== (lit === RELAYS.length) ||
    (stage === 'title' && (x !== 0 || y !== 0 || lit !== 0 || moves !== 0))
  )
    return initialRelay();
  return { x, y, lit, moves, stage };
}
