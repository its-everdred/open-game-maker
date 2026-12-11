import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { Fold } from './Fold';
import { MenuPanel } from './MenuPanel';
import { PlayRoot } from './PlayRoot';
import { AccessibilityPage, ControlsPage, GameOptionsPage, RunOptionsPage } from './SettingsPages';
import { SoundBlock } from './Sound';

afterEach(cleanup);

// Core #2423: every control in the menu family is a UI library component, so a glass token change reaches it.
const settings = { volume: 1, mute: false, textScale: 1 } as never;

it('builds the play menu root from library buttons and orbs', () => {
  render(
    <PlayRoot
      settings={settings}
      onSettings={vi.fn()}
      resumeRef={null}
      onResume={vi.fn()}
      onRestart={vi.fn()}
      onLeave={vi.fn()}
      onEdit={vi.fn()}
      onBug={vi.fn()}
      onMore={vi.fn()}
    />,
  );
  expect(screen.getByRole('button', { name: 'Resume' })).toHaveClass('ogm-glass-button', 'ogm-tone-go', 'mf-btn');
  expect(screen.getByRole('button', { name: 'Restart' })).toHaveClass('ogm-glass-button', 'ogm-tone-glass');
  expect(screen.getByRole('button', { name: 'Leave game' })).toHaveClass('ogm-glass-button');
  for (const name of ['Sound', 'Edit', 'Report a bug', 'More'])
    expect(screen.getByRole('button', { name })).toHaveClass('ogm-glass-orb', 'mf-orb');
  for (const button of screen.getAllByRole('button')) expect(button).not.toHaveClass('mf-glass');
});

it('draws the panel as a GlassSheet with a GlassOrb back', () => {
  render(
    <MenuPanel label="More" title="More" onBack={vi.fn()}>
      <p>Body</p>
    </MenuPanel>,
  );
  expect(screen.getByRole('dialog', { name: 'More' })).toHaveClass('ogm-glass-sheet', 'mf-panel');
  expect(screen.getByRole('button', { name: 'Back' })).toHaveClass('ogm-glass-orb', 'ogm-size-sm');
});

it('uses library sliders and toggle buttons for sound', () => {
  const onMute = vi.fn();
  render(
    <SoundBlock
      open
      sliders={[{ label: 'Music', icon: 'rhythm', value: 0.5, onChange: vi.fn() }]}
      muted={false}
      onMute={onMute}
      haptics
      onHaptics={vi.fn()}
    />,
  );
  expect(screen.getByRole('slider', { name: 'Music' })).toHaveClass('ogm-glass-slider');
  const mute = screen.getByRole('button', { name: 'Mute' });
  expect(mute).toHaveClass('ogm-glass-button', 'ogm-tone-ghost');
  expect(screen.getByRole('button', { name: 'Haptics' })).toHaveClass('ogm-glass-button', 'ogm-tone-glass');
  fireEvent.click(mute);
  expect(onMute).toHaveBeenCalledWith(true);
});

it('uses GlassSwitch, GlassSlider, GlassSelect and GlassRow on the settings pages', () => {
  const onChange = vi.fn();
  render(
    <AccessibilityPage settings={{ ...(settings as object), reduceMotion: false } as never} onChange={onChange} />,
  );
  const motion = screen.getByRole('switch', { name: 'Reduce motion' });
  expect(motion).toHaveClass('ogm-glass-switch', 'mf-switch');
  expect(motion.closest('.mf-row')).toHaveClass('ogm-glass-row');
  expect(screen.getByRole('slider', { name: 'Screen shake' })).toHaveClass('ogm-glass-slider');
  fireEvent.click(motion);
  expect(onChange).toHaveBeenCalledWith({ reduceMotion: true });
  cleanup();

  render(
    <GameOptionsPage
      options={
        [{ kind: 'choice', id: 'mode', label: 'Mode', default: 'a', choices: [{ value: 'a', label: 'A' }] }] as never
      }
      values={{}}
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByRole('combobox', { name: 'Mode' }).parentElement).toHaveClass('ogm-glass-select');
});

it('uses GlassSegmented, GlassOrb and GlassButton on the run-start sheet', () => {
  const onChange = vi.fn();
  render(
    <RunOptionsPage
      options={
        [
          {
            kind: 'choice',
            id: 'map',
            label: 'Map',
            default: 'a',
            choices: [
              { value: 'a', label: 'Forest' },
              { value: 'b', label: 'Cave' },
            ],
          },
          { kind: 'number', id: 'lives', label: 'Lives', default: 3, min: 1, max: 5, step: 1 },
        ] as never
      }
      values={{}}
      onChange={onChange}
      onPlay={vi.fn()}
    />,
  );
  expect(screen.getByRole('group', { name: 'Map' })).toHaveClass('ogm-glass-segmented', 'mf-vis');
  fireEvent.click(screen.getByRole('button', { name: 'Cave' }));
  expect(onChange).toHaveBeenCalledWith({ map: 'b' });
  expect(screen.getByRole('button', { name: 'Higher lives' })).toHaveClass('ogm-glass-orb');
  expect(screen.getByRole('button', { name: 'Play' })).toHaveClass('ogm-glass-button', 'ogm-tone-go');
});

it('makes key bindings, reset and fold rows library controls', () => {
  render(<ControlsPage actions={{}} bindings={{ Space: 'jump' }} onChange={vi.fn()} onReset={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'jump: Space' })).toHaveClass('ogm-glass-button', 'mf-key');
  expect(screen.getByRole('group', { name: 'jump' })).toHaveClass('ogm-glass-row');
  expect(screen.getByRole('button', { name: 'Reset controls' })).toHaveClass('ogm-glass-button');
  cleanup();
  render(
    <Fold open={false} onToggle={vi.fn()} title="Main">
      <span />
    </Fold>,
  );
  expect(screen.getByRole('button', { name: 'Main' })).toHaveClass('ogm-glass-menu-item', 'mf-row');
});
