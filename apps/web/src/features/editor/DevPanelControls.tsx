import type { EditorCommand, GameManifest, PlacementResult } from '@ogm/contracts/browser';

import { GlassEditorControl, GlassEditorControlGroup, GlassSwatches } from '../../components/glass/GlassEditorControls';
import { GlassEditorTile } from '../../components/glass/GlassEditorTile';
import { ControlWidget, type ControlContext } from './Inspector';
import type { InstanceCountChange } from './instanceCount';

type Actions = {
  changedIds: ReadonlySet<string>;
  onReset(id: string): void;
  onCommand(command: EditorCommand): void;
  onInstanceCount?(change: InstanceCountChange): Promise<PlacementResult>;
  palette?: GameManifest['palette']['items'];
};

type Props = Actions & { contexts: readonly ControlContext[]; layout?: 'arena' };

/** Render controls in their game-declared groups. */
export function DevPanelControls({ contexts, layout, ...actions }: Props) {
  const groups = new Map<string, ControlContext[]>();
  for (const context of contexts) {
    const group = context.control.group || 'Tuning';
    groups.set(group, [...(groups.get(group) ?? []), context]);
  }
  return [...groups].map(([group, groupContexts]) => {
    const heroClass = layout === 'arena' && groupContexts.find(({ control }) => control.label === 'Class');
    const weapon = heroClass && groupContexts.find(({ control }) => control.label === 'Weapon');
    return (
      <GlassEditorControlGroup label={group} key={group}>
        {heroClass && (
          <div className="dev-arena-hero">
            <DevPanelControl context={heroClass} {...actions} compact="class" />
            {weapon && <DevPanelControl context={weapon} {...actions} compact="choice" />}
          </div>
        )}
        {groupContexts
          .filter((context) => context !== heroClass && context !== weapon)
          .map((context) => (
            <DevPanelControl context={context} key={context.control.id} {...actions} showReset={layout !== 'arena'} />
          ))}
      </GlassEditorControlGroup>
    );
  });
}

export function DevPanelControl({
  context,
  changedIds,
  onReset,
  onCommand,
  onInstanceCount,
  palette,
  compact,
  showReset = false,
}: Actions & { context: ControlContext; compact?: 'choice' | 'class'; showReset?: boolean }) {
  const { control, value } = context;
  const widget = control.widget;
  const changed = changedIds.has(control.id);
  const set = (value: string) => onCommand({ op: 'set', control: control.id, targets: context.targets, value });
  const artwork = palette?.filter(
    ({ prefab }) => widget.kind === 'choice' && widget.options.some((option) => option.value === prefab),
  );

  if (compact === 'class' && widget.kind === 'choice' && artwork?.some(({ thumbnail }) => thumbnail)) {
    return (
      <div className="dev-arena-classes" role="group" aria-label={control.label}>
        {widget.options.map((option) => (
          <GlassEditorTile
            key={option.value}
            label={option.label}
            thumbnail={artwork.find(({ prefab }) => prefab === option.value)?.thumbnail}
            variant="class"
            pressed={value === option.value}
            onClick={() => set(option.value)}
          />
        ))}
      </div>
    );
  }
  const controlWidget = (
    <ControlWidget
      context={context}
      onCommand={onCommand}
      onInstanceCount={onInstanceCount}
      editorStyle={changed ? 'changed' : 'saved'}
    />
  );
  if (compact) return <div className="dev-arena-choice">{controlWidget}</div>;

  return (
    <GlassEditorControl
      label={control.label}
      changed={changed}
      value={widget.kind === 'slider' && typeof value === 'number' ? `${value}${widget.unit ?? ''}` : undefined}
      reset={showReset && changed ? { label: `Reset ${control.label}`, onClick: () => onReset(control.id) } : undefined}
    >
      {widget.kind === 'color' && widget.palette?.length ? (
        <GlassSwatches
          label={control.label}
          options={widget.palette.map((color) => ({ value: color, label: `${control.label}: ${color}`, color }))}
          value={typeof value === 'string' ? value : ''}
          onValueChange={set}
        />
      ) : (
        controlWidget
      )}
    </GlassEditorControl>
  );
}
