import type { ReactNode, Ref } from 'react';

import { GlassButton, GlassSegmented } from '../../components/glass';
import { GlassEditorPanel } from '../../components/glass/GlassEditor';
import { GlassEditorChangeCount } from '../../components/glass/GlassEditorControls';
import './dev-panel.css';

type DevPanelProps = {
  title: string;
  changed: number;
  children: ReactNode;
  onRevert(): void;
  onSave(): void;
  saving?: boolean;
  saveDisabled?: boolean;
  error?: string;
  layout?: 'arena' | 'visuals';
  sideControls?: ReactNode;
  panelRef?: Ref<HTMLDivElement>;
  /** Before/after split over the game; the toggle shows only while the panel has unsaved changes. */
  compare?: { on: boolean; onChange(on: boolean): void };
};

/** The shared frame for a game-declared editor panel. */
export function DevPanel({
  title,
  changed,
  children,
  onRevert,
  onSave,
  saving = false,
  saveDisabled = false,
  error,
  layout,
  sideControls,
  panelRef,
  compare,
}: DevPanelProps) {
  return (
    <GlassEditorPanel
      ref={panelRef}
      className="dev-panel"
      showCollapse={layout !== 'visuals'}
      title={title}
      layout={layout}
      sideControls={sideControls}
      headerActions={
        <>
          {changed > 0 && <GlassEditorChangeCount count={changed} />}
          {compare && changed > 0 ? (
            <div className="dev-panel-compare">
              <GlassSegmented
                label="Compare"
                density="tight"
                value={compare.on ? 'split' : 'off'}
                options={[
                  { value: 'split', label: 'Split' },
                  { value: 'off', label: 'Off' },
                ]}
                onValueChange={(value) => compare.onChange(value === 'split')}
              />
            </div>
          ) : null}
        </>
      }
      footer={
        <>
          <GlassButton tone="ghost" size="sm" onClick={onRevert} disabled={changed === 0 || saving}>
            Revert
          </GlassButton>
          <GlassButton tone="go" size="sm" onClick={onSave} disabled={changed === 0 || saving || saveDisabled}>
            Save as default
          </GlassButton>
        </>
      }
    >
      {error ? <p role="alert">{error}</p> : null}
      {children}
    </GlassEditorPanel>
  );
}
