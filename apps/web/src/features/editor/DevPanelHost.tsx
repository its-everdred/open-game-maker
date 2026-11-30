import { useEffect, useRef, useState } from 'react';
import type { ControlDecl, DesignDoc, EditorCommand, GameManifest } from '@ogm/contracts/browser';
import { DevPanel } from './DevPanel';
import { DevPanelIcon } from './DevPanelIcon';
import { DevPanelControls } from './DevPanelControls';
import { usePanelNavigation } from './panel-navigation';
import { controlContext, type ControlContext } from './Inspector';
import type { InstanceCountChange } from './instanceCount';
import type { PlacementResult } from '@ogm/contracts/browser';

type Panel = NonNullable<GameManifest['editorPanels']>[number];
export type PanelChange = {
  context: ControlContext;
  resets: EditorCommand[];
  baseValues: Record<string, unknown>;
  structural?: { controlId: string; prefab: string; entityIds: string[] };
  values: { targets: 'global' | string[]; value: unknown }[];
};
type Props = {
  panels: readonly Panel[];
  controls: readonly ControlDecl[];
  doc: DesignDoc;
  shipped: DesignDoc;
  selectedIds: readonly string[];
  readOnly: boolean;
  saving?: boolean;
  onCommand(command: EditorCommand): void;
  onInstanceCount?(change: InstanceCountChange): Promise<PlacementResult>;
  onAction(id: string): void;
  onRevert(changes: readonly PanelChange[]): void;
  onSave(changes: readonly PanelChange[]): void;
};
const labels: Record<Panel['id'], string> = {
  map: 'Map',
  arena: 'Arena',
  visuals: 'Visuals',
  characters: 'Characters',
  tuning: 'Tuning',
  audio: 'Audio',
};
const order: Panel['id'][] = ['map', 'arena', 'visuals', 'characters', 'tuning', 'audio'];

export function DevPanelHost({
  panels,
  controls,
  doc,
  shipped,
  selectedIds,
  readOnly,
  saving = false,
  onCommand,
  onInstanceCount,
  onAction,
  onRevert,
  onSave,
}: Props) {
  const navigation = usePanelNavigation();
  const available = order.flatMap((id) => {
    const panel = panels.find((candidate) => candidate.id === id);
    return panel ? [panel] : [];
  });
  const [selected, setSelected] = useState<Panel['id']>();
  const [railOpen, setRailOpen] = useState(true);
  const panel = available.find((candidate) => candidate.id === selected);
  const selectedEntity = selectedIds.map((id) => doc.entities[id]).find((entity) => entity !== undefined);
  const lastEntity = useRef(selectedEntity);
  useEffect(() => {
    if (selectedEntity) lastEntity.current = selectedEntity;
  }, [selectedEntity]);
  const active: PanelChange[] = controls
    .filter(
      (control) =>
        panel?.controls.includes(control.id) &&
        ['slider', 'toggle', 'choice', 'color', 'count', 'text'].includes(control.widget.kind),
    )
    .flatMap((control) => {
      const structuralCount =
        control.widget.kind === 'count' && control.widget.semantics === 'instances' && control.scope === 'prefab';
      const prefab = structuralCount && control.widget.kind === 'count' ? control.widget.prefab : undefined;
      const shippedCandidates = structuralCount
        ? Object.values(shipped.entities).filter((entity) => !prefab || entity.prefab === prefab)
        : [];
      const candidatePrefabs = new Set(shippedCandidates.map((entity) => entity.prefab));
      const fallback = candidatePrefabs.size === 1 ? shippedCandidates[0] : undefined;
      const context = controlContext(
        control,
        doc,
        (selectedEntity && (!prefab || selectedEntity.prefab === prefab) ? selectedEntity : undefined) ??
          (structuralCount &&
          lastEntity.current &&
          selectedIds.includes(lastEntity.current.id) &&
          (!prefab || lastEntity.current.prefab === prefab)
            ? lastEntity.current
            : fallback),
      );
      if (!context) return [];
      const targets = context.targets === 'global' ? ['global' as const] : context.targets;
      const values = targets.map((id) => {
        const current = id === 'global' ? context : controlContext(control, doc, doc.entities[id]);
        return {
          targets: id === 'global' ? ('global' as const) : [id],
          value: current ? current.value : control.default,
        };
      });
      const baseValues: Record<string, unknown> = {};
      const resets: EditorCommand[] = targets.map((id) => {
        baseValues[`${control.id}@${id}`] =
          id === 'global' ? shipped.globals[control.id] : shipped.entities[id]?.props[control.id];
        return { op: 'reset', control: control.id, targets: id === 'global' ? 'global' : [id] };
      });
      if (structuralCount && context.prefab) {
        const current = Object.values(doc.entities)
          .filter((entity) => entity.prefab === context.prefab)
          .map((entity) => entity.id);
        const baseline = Object.values(shipped.entities)
          .filter((entity) => entity.prefab === context.prefab)
          .map((entity) => entity.id);
        const entityIds = [
          ...current.filter((id) => !baseline.includes(id)),
          ...baseline.filter((id) => !current.includes(id)),
        ];
        return [
          {
            context,
            values: [{ targets: entityIds, value: current.length }],
            resets: [],
            baseValues: {},
            structural: { controlId: control.id, prefab: context.prefab, entityIds },
          },
        ];
      }
      return [{ context, values, resets, baseValues }];
    });
  const changed = active.filter(({ context, values, baseValues, structural }) =>
    structural
      ? structural.entityIds.length > 0
      : !(context.control.widget.kind === 'count' && context.control.widget.semantics === 'instances') &&
        values.some(
          (value) =>
            JSON.stringify(value.value) !==
            JSON.stringify(
              baseValues[`${context.control.id}@${value.targets === 'global' ? 'global' : value.targets[0]}`] ===
                undefined
                ? context.control.default
                : baseValues[`${context.control.id}@${value.targets === 'global' ? 'global' : value.targets[0]}`],
            ),
        ),
  );
  const actionGroups = new Map<string, NonNullable<Panel['actions']>>();
  const seenActions = new Set<string>();
  for (const action of panel?.actions ?? []) {
    if (seenActions.has(action.id)) continue;
    seenActions.add(action.id);
    const group = action.group || 'Actions';
    actionGroups.set(group, [...(actionGroups.get(group) ?? []), action]);
  }
  if (available.length === 0) return null;
  return (
    <div className="dev-panel-host">
      <nav className="dev-panel-picks" aria-label="Editor panels">
        <button
          type="button"
          aria-label={railOpen ? 'Minimize editor panels' : 'Show editor panels'}
          aria-expanded={railOpen}
          onClick={() => {
            setRailOpen(!railOpen);
            if (railOpen) {
              setSelected(undefined);
              navigation.closeMap();
              navigation.closeChat();
            }
          }}
        >
          <span aria-hidden="true">{railOpen ? '‹' : '›'}</span>
        </button>
        {railOpen &&
          available.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={labels[item.id]}
              aria-pressed={item.id === panel?.id}
              onClick={() => {
                navigation.closeChat();
                if (item.id === 'map') {
                  setSelected(undefined);
                  navigation.map();
                } else {
                  navigation.closeMap();
                  setSelected(item.id === selected ? undefined : item.id);
                }
              }}
            >
              <DevPanelIcon id={item.id} />
            </button>
          ))}
        {railOpen && (
          <button
            type="button"
            aria-label="Chat"
            onClick={() => {
              setSelected(undefined);
              navigation.closeMap();
              navigation.chat();
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-5 4v-4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
            </svg>
          </button>
        )}
      </nav>
      {panel ? (
        <DevPanel
          key={panel.id}
          title={labels[panel.id]}
          changed={changed.length}
          saving={readOnly || saving}
          onRevert={() => onRevert(changed)}
          onSave={() => onSave(changed)}
        >
          <fieldset className="dev-panel-fields" disabled={readOnly}>
            <DevPanelControls
              contexts={active.map(({ context }) => context)}
              changedIds={new Set(changed.map(({ context }) => context.control.id))}
              onReset={(id) => onRevert(changed.filter(({ context }) => context.control.id === id))}
              onCommand={onCommand}
              onInstanceCount={onInstanceCount}
            />
          </fieldset>
          {[...actionGroups].map(([group, actions]) => (
            <section className="dev-control-group" aria-label={group} key={group}>
              <h3>{group}</h3>
              {actions.map((action) => (
                <button
                  className="dev-panel-action"
                  type="button"
                  key={action.id}
                  disabled={readOnly}
                  onClick={() => onAction(action.id)}
                >
                  {action.label}
                </button>
              ))}
            </section>
          ))}
        </DevPanel>
      ) : null}
    </div>
  );
}
