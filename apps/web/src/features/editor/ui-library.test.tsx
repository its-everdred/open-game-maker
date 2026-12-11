import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ControlDecl } from '@ogm/contracts/browser';

import { DevPanelControls } from './DevPanelControls';
import { ControlWidget, type ControlContext } from './Inspector';
import { SplitCompare } from './SplitCompare';
import { Tools } from './Tools';
import { MapEditor } from './map/MapEditor';

/* Core #2423: every editor control is a UI library component, so a glass token change reaches all of them. */

vi.mock('./api', () => ({
  getEditorScene: vi.fn().mockResolvedValue({
    rev: 1,
    doc: { packAdapter: 'test', layers: { ground: { kind: 'tiles', order: 0 } } },
    sprites: {},
  }),
  saveEditorScene: vi.fn(),
}));
vi.mock('./map/pack', () => ({
  packFor: () => ({ groups: [], layerFor: () => 'ground', adapter: { facings: () => [] } }),
  assetLabels: () => new Map(),
}));
vi.mock('./map/MapCanvas', () => ({
  MapCanvas: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

afterEach(cleanup);
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  },
);

function context(widget: ControlDecl['widget'], value: unknown, label = 'Speed'): ControlContext {
  return {
    control: { id: 'enemy.speed', label, scope: 'global', path: '/globals/x', widget, default: value } as ControlDecl,
    targets: 'global',
    value,
    scopeLabel: 'All',
  };
}

describe('editor controls use the UI library', () => {
  it('builds the tools bar from glass buttons, a glass checkbox and a glass field', () => {
    const onTool = vi.fn();
    render(
      <Tools
        tools={['select', 'place']}
        active="select"
        snap={{ version: 1, enabled: true, grid: 1 }}
        canUndo
        canRedo={false}
        onTool={onTool}
        onSnap={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
      />,
    );
    for (const name of ['select', 'place', 'Undo', 'Redo']) {
      expect(screen.getByRole('button', { name })).toHaveClass('ogm-glass-button');
    }
    expect(screen.getByRole('button', { name: 'select' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: 'Snap' }).parentElement).toHaveClass('ogm-glass-checkbox');
    expect(screen.getByRole('spinbutton', { name: 'Grid' })).toHaveClass('ogm-glass-input');
    fireEvent.click(screen.getByRole('button', { name: 'place' }));
    expect(onTool).toHaveBeenCalledWith('place');
  });

  it('renders every inspector widget kind as its library component', () => {
    const onCommand = vi.fn();
    const widgets: [ControlDecl['widget'], unknown, string][] = [
      [{ kind: 'slider', min: 0, max: 10, step: 1 } as ControlDecl['widget'], 4, 'Speed'],
      [{ kind: 'count', min: 0, max: 5 } as ControlDecl['widget'], 2, 'Count'],
      [
        {
          kind: 'choice',
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ],
        } as ControlDecl['widget'],
        'a',
        'Few',
      ],
      [
        {
          kind: 'choice',
          options: ['a', 'b', 'c', 'd', 'e'].map((value) => ({ value, label: value.toUpperCase() })),
        } as ControlDecl['widget'],
        'a',
        'Many',
      ],
      [{ kind: 'color' } as ControlDecl['widget'], '#ff0000', 'Tint'],
      [{ kind: 'text', maxLength: 10 } as ControlDecl['widget'], 'hi', 'Name'],
      [{ kind: 'asset' } as ControlDecl['widget'], undefined, 'Model'],
    ];
    render(
      <>
        {widgets.map(([widget, value, label]) => (
          <ControlWidget
            key={label}
            context={context(widget, value, label)}
            onCommand={onCommand}
            onPickAsset={vi.fn()}
          />
        ))}
      </>,
    );
    expect(screen.getByRole('slider', { name: 'Speed' })).toHaveClass('ogm-glass-slider');
    expect(screen.getByRole('button', { name: 'Decrease Count' })).toHaveClass('ogm-glass-orb');
    expect(screen.getByRole('button', { name: 'Increase Count' })).toHaveClass('ogm-glass-orb');
    expect(screen.getByRole('group', { name: 'Few' })).toHaveClass('ogm-glass-segmented');
    expect(screen.getByRole('combobox', { name: 'Many' }).parentElement).toHaveClass('ogm-glass-select');
    expect(screen.getByLabelText('Tint')).toHaveClass('ogm-glass-input');
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveClass('ogm-glass-input');
    expect(screen.getByRole('button', { name: 'Model' })).toHaveClass('ogm-glass-button');

    fireEvent.click(within(screen.getByRole('group', { name: 'Few' })).getByRole('button', { name: 'B' }));
    expect(onCommand).toHaveBeenLastCalledWith({ op: 'set', control: 'enemy.speed', targets: 'global', value: 'b' });
    fireEvent.click(screen.getByRole('button', { name: 'Increase Count' }));
    expect(onCommand).toHaveBeenLastCalledWith({ op: 'set', control: 'enemy.speed', targets: 'global', value: 3 });
  });

  it('makes palette swatches and the reset action glass orbs', () => {
    const onCommand = vi.fn();
    const onReset = vi.fn();
    render(
      <DevPanelControls
        contexts={[context({ kind: 'color', palette: ['#ff0000', '#00ff00'] } as ControlDecl['widget'], '#ff0000')]}
        changedIds={new Set(['enemy.speed'])}
        onReset={onReset}
        onCommand={onCommand}
      />,
    );
    const red = screen.getByRole('button', { name: 'Speed: #ff0000' });
    expect(red).toHaveClass('ogm-glass-orb');
    expect(red).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Speed: #00ff00' }));
    expect(onCommand).toHaveBeenCalledWith({ op: 'set', control: 'enemy.speed', targets: 'global', value: '#00ff00' });
    const reset = screen.getByRole('button', { name: 'Reset Speed' });
    expect(reset).toHaveClass('ogm-glass-orb');
    expect(reset.querySelector('svg, .icon')).not.toBeNull();
    fireEvent.click(reset);
    expect(onReset).toHaveBeenCalledWith('enemy.speed');
  });

  it('draws the compare handle and labels from the library', () => {
    const root = document.createElement('div');
    document.body.append(root);
    render(<SplitCompare before="data:image/png;base64," root={root} />);
    expect(screen.getByRole('slider', { name: 'Drag to compare' })).toHaveClass('ogm-glass-orb');
    expect(screen.getByText('SAVED')).toHaveClass('ogm-glass-tag');
    expect(screen.getByText('NOW')).toHaveClass('ogm-glass-tag');
    root.remove();
  });

  it('gives the map maker glass orbs and glass layer rows', async () => {
    render(<MapEditor gameId="g" scene="cellar" />);
    for (const name of ['Undo', 'Redo', 'Saved', 'Select and move', 'Paint', 'Erase', 'Layers']) {
      expect(await screen.findByRole('button', { name })).toHaveClass('ogm-glass-orb');
    }
    expect(screen.getByRole('button', { name: 'Select and move' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    const ground = within(screen.getByRole('list', { name: 'Layers' })).getByRole('button', { name: 'Ground' });
    expect(ground).toHaveClass('ogm-glass-menu-item');
    expect(ground).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(ground);
    expect(ground).toHaveAttribute('aria-pressed', 'false');
  });
});
