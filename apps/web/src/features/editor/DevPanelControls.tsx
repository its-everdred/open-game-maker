import type { EditorCommand } from '@ogm/contracts/browser';

import { Icon } from '../../components/Icon';
import { GlassOrb } from '../../components/glass';
import { ControlWidget, type ControlContext } from './Inspector';
import type { InstanceCountChange } from './instanceCount';
import type { PlacementResult } from '@ogm/contracts/browser';

type Props = {
  contexts: readonly ControlContext[];
  changedIds: ReadonlySet<string>;
  onReset(id: string): void;
  onCommand(command: EditorCommand): void;
  onInstanceCount?(change: InstanceCountChange): Promise<PlacementResult>;
};

/** Render controls in their game-declared groups. */
export function DevPanelControls({ contexts, changedIds, onReset, onCommand, onInstanceCount }: Props) {
  const groups = new Map<string, ControlContext[]>();
  for (const context of contexts) {
    const group = context.control.group || 'Tuning';
    groups.set(group, [...(groups.get(group) ?? []), context]);
  }
  return [...groups].map(([group, contexts]) => (
    <section className="dev-control-group" key={group} aria-label={group}>
      <h3>{group}</h3>
      {contexts.map((context) => {
        const { control, value } = context;
        const changed = changedIds.has(control.id);
        return (
          <div className={`dev-control${changed ? ' is-changed' : ''}`} key={control.id}>
            <span>{control.label}</span>
            {control.widget.kind === 'color' && control.widget.palette?.length ? (
              <div className="dev-control-swatches" role="group" aria-label={control.label}>
                {control.widget.palette.map((color) => (
                  <GlassOrb
                    key={color}
                    className="dev-control-swatch"
                    aria-label={`${control.label}: ${color}`}
                    aria-pressed={value === color}
                    style={{ backgroundColor: color }}
                    onClick={() =>
                      onCommand({ op: 'set', control: control.id, targets: context.targets, value: color })
                    }
                  />
                ))}
              </div>
            ) : (
              <ControlWidget context={context} onCommand={onCommand} onInstanceCount={onInstanceCount} />
            )}
            {control.widget.kind === 'slider' && typeof value === 'number' ? (
              <output className="dev-control-value">
                {value}
                {control.widget.unit ?? ''}
              </output>
            ) : null}
            {changed ? (
              <GlassOrb
                className="dev-control-reset"
                aria-label={`Reset ${control.label}`}
                onClick={() => onReset(control.id)}
              >
                <Icon name="undo" />
              </GlassOrb>
            ) : null}
          </div>
        );
      })}
    </section>
  ));
}
