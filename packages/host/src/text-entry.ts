import type { TextEntryOptions } from '@ogm/contracts/game';

export type TextEntryButton = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'start';
export type TextEntryEffect = 'type' | 'delete' | 'accept' | 'cancel';

/** Adapter for the Deck's native on-screen keyboard. The browser host uses the grid. */
export interface TextEntryOsk {
  open(options: TextEntryOptions): Promise<string | null>;
}

export const TEXT_ENTRY_COLUMNS = 10;
const LETTERS_AND_DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

type CellAction = { action: 'type'; character: string } | { action: 'delete' | 'done' };
export type TextEntryCell = CellAction & { row: number; column: number; width: number };

function layout(characters: string[]): TextEntryCell[] {
  const actions = characters.map((character): CellAction => ({ action: 'type', character }));
  actions.push({ action: 'delete' }, { action: 'done' });
  let row = 0;
  let column = 0;
  return actions.map((action) => {
    const width = action.action === 'type' ? 1 : 2;
    if (column + width > TEXT_ENTRY_COLUMNS) {
      row += 1;
      column = 0;
    }
    const cell = { ...action, row, column, width };
    column += width;
    return cell;
  });
}

function columnDistance(column: number, cell: TextEntryCell): number {
  return Math.max(0, cell.column - column, column - (cell.column + cell.width - 1));
}

/** State and input for both the browser and native Player renderers. */
export function createTextEntry(options: TextEntryOptions) {
  const charset = options.charset ?? (options.kind === 'name' ? LETTERS_AND_DIGITS + " -'" : LETTERS_AND_DIGITS);
  const characters = [...new Set(charset)];
  const cells = layout(characters);
  let selected = 0;
  let value = '';

  function type(character: string): TextEntryEffect | undefined {
    const allowed = characters.includes(character)
      ? character
      : characters.find((candidate) => candidate.toUpperCase() === character.toUpperCase());
    if (allowed === undefined || value.length + allowed.length > options.maxLength) return;
    value += allowed;
    return 'type';
  }

  function back(): TextEntryEffect {
    if (!value) return 'cancel';
    const remaining = [...value];
    remaining.pop();
    value = remaining.join('');
    return 'delete';
  }

  function select(index: number): TextEntryEffect | undefined {
    const cell = cells[index];
    if (!cell) return;
    selected = index;
    switch (cell.action) {
      case 'type':
        return type(cell.character);
      case 'delete':
        return back();
      case 'done':
        return 'accept';
    }
  }

  function onButton(button: TextEntryButton): TextEntryEffect | undefined {
    switch (button) {
      case 'start':
        return 'accept';
      case 'back':
        return back();
      case 'confirm':
        return select(selected);
      case 'left':
      case 'right': {
        const next = selected + (button === 'left' ? -1 : 1);
        if (cells[next]?.row === cells[selected]?.row) selected = next;
        return;
      }
      case 'up':
      case 'down': {
        const current = cells[selected]!;
        const row = current.row + (button === 'up' ? -1 : 1);
        const column = current.column + (current.width - 1) / 2;
        let bestDistance = Infinity;
        cells.forEach((cell, index) => {
          if (cell.row !== row) return;
          const distance = columnDistance(column, cell);
          if (distance >= bestDistance) return;
          bestDistance = distance;
          selected = index;
        });
        return;
      }
    }
  }

  for (const character of options.initial ?? '') type(character);
  return {
    cells: cells as readonly TextEntryCell[],
    get selected() {
      return selected;
    },
    get value() {
      return value;
    },
    get full() {
      return value.length >= options.maxLength;
    },
    type,
    select,
    onButton,
  };
}
