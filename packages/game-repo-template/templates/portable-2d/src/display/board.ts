import type { MiniContext } from '@gm/sdk/mini';

import { GRID_HEIGHT, GRID_WIDTH, RELAYS, type RelayState } from '../sim/relay.js';

const colors = {
  background: '#091623',
  rail: '#263c4a',
  floor: '#112833',
  floorAlt: '#142d3a',
  ice: '#d6f3ed',
  light: '#80f6c4',
  amber: '#ffbe73',
  dim: '#527681',
} as const;

const SIZE = 28;
const LEFT = 76;
const TOP = 53;

export function paintBoard(context: MiniContext, state: RelayState, font: string): void {
  context.fillStyle = colors.background;
  context.fillRect(0, 0, 320, 240);
  context.fillStyle = colors.rail;
  context.fillRect(LEFT - 4, TOP - 4, GRID_WIDTH * SIZE + 8, GRID_HEIGHT * SIZE + 8);
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      context.fillStyle = (x + y) % 2 === 0 ? colors.floor : colors.floorAlt;
      context.fillRect(LEFT + x * SIZE, TOP + y * SIZE, SIZE - 1, SIZE - 1);
    }
  }
  for (const [index, relay] of RELAYS.entries()) {
    const x = LEFT + relay.x * SIZE;
    const y = TOP + relay.y * SIZE;
    context.fillStyle = index < state.lit ? colors.light : index === state.lit ? colors.amber : colors.dim;
    context.fillRect(x + 7, y + 9, 14, 10);
    context.fillRect(x + 9, y + 5, 10, 18);
    context.fillStyle = colors.background;
    context.fillRect(x + 11, y + 10, 6, 7);
  }
  const x = LEFT + state.x * SIZE;
  const y = TOP + state.y * SIZE;
  context.fillStyle = colors.ice;
  context.fillRect(x + 11, y + 8, 6, 12);
  context.fillRect(x + 8, y + 11, 12, 6);
  context.fillStyle = colors.background;
  context.fillRect(x + 13, y + 12, 2, 2);

  context.font = font;
  context.fillStyle = colors.ice;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(`RELAYS ${state.lit} - ${RELAYS.length}`, 160, 25);
  context.fillStyle = colors.amber;
  context.fillText('LIGHT THE RELAYS', 160, 219);
}
