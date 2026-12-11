import { useEffect, useRef, useState } from 'react';
import type { ControlDecl, DesignDoc, EditorCommand, GameManifest } from '@ogm/contracts/browser';
import { GlassButton } from '../../components/glass';
import { GlassEditorRail } from '../../components/glass/GlassEditor';
import { GlassEditorControlGroup } from '../../components/glass/GlassEditorControls';
import { ArenaPalette, isPaletteAction, useArenaLandscape } from './ArenaPalette';
import { useHd2dDraft, type Hd2dPanelProps } from './hd2d/useHd2dDraft';
import { changedVisuals } from './hd2d/visuals-controls';
import { VisualsControls } from './hd2d/VisualsControls';
import { DevPanel } from './DevPanel';
import { DevPanelIcon } from './DevPanelIcon';
import { DevPanelControl, DevPanelControls } from './DevPanelControls';
import { SplitCompare } from './SplitCompare';
import { usePanelNavigation } from './panel-navigation';
import { controlContext, type ControlContext } from './Inspector';
import type { InstanceCountChange } from './instanceCount';
import type { PlacementResult } from '@ogm/contracts/browser';

type Panel = NonNullable<GameManifest['editorPanels']>[number];
export type PanelChange = {
  context: ControlContext;
  resets: EditorCommand[];
  baseValues: Record<string, unknown>;
  effectiveBaseValues?: Record<string, unknown>;
  structural?: { controlId: string; prefab: string; entityIds: string[] };
  values: { targets: 'global' | string[]; value: unknown }[];
};
type Props = {
  panels: readonly Panel[];
  palette?: GameManifest['palette']['items'];
  lighting?: Hd2dPanelProps;
  controls: readonly ControlDecl[];
  doc: DesignDoc;
  shipped: DesignDoc;
  propertyBaseline?: DesignDoc;
  overrideKeys?: string[];
  selectedIds: readonly string[];
  readOnly: boolean;
  saving?: boolean;
  saveDisabled?: boolean;
  error?: string;
  onCommand(command: EditorCommand): void;
  onInstanceCount?(change: InstanceCountChange): Promise<PlacementResult>;
  onAction(id: string): void;
  onRevert(changes: readonly PanelChange[]): void;
  onSave(changes: readonly PanelChange[]): void;
  panelState?: Readonly<Record<string, { visible: boolean; values?: Record<string, unknown> }>>;
  /** A still of the running game, for the saved side of the before/after split. */
  captureLook?(): Promise<string | undefined>;
  /** The element the running game fills; the split covers it. */
  compareRoot?: HTMLElement | null;
};
/**
 * The game's report frames are sampled at most every 5 s, so a still is taken only after the panel has had no
 * unsaved changes for longer than that; otherwise it could still show the values just reverted.
 */
export const SAVED_LOOK_SETTLE_MS = 6_000;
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
  palette = [],
  lighting,
  controls,
  doc,
  shipped,
  propertyBaseline = shipped,
  overrideKeys = [],
  selectedIds,
  readOnly,
  saving = false,
  saveDisabled = false,
  error,
  onCommand,
  onInstanceCount,
  onAction,
  onRevert,
  onSave,
  panelState = {},
  captureLook,
  compareRoot,
}: Props) {
  const navigation = usePanelNavigation();
  const arenaLandscape = useArenaLandscape();
  const runtimeLighting = useHd2dDraft(lighting);
  const available = order.flatMap((id) => {
    if (panelState[id]?.visible === false) return [];
    const panel = panels.find((candidate) => candidate.id === id);
    if (panel) return [panel];
    return id === 'visuals' && runtimeLighting ? [{ id, controls: [] }] : [];
  });
  const [selected, setSelected] = useState<Panel['id']>();
  useEffect(() => {
    if (selected && !available.some((candidate) => candidate.id === selected)) setSelected(undefined);
  }, [available, selected]);
  const panel = navigation.mapOpen || navigation.chatOpen ? undefined : available.find(({ id }) => id === selected);
  const visuals = panel?.id === 'visuals' ? runtimeLighting : undefined;
  const panelRef = useRef<HTMLDivElement>(null);
  const selectedEntity = selectedIds.map((id) => doc.entities[id]).find((entity) => entity !== undefined);
  const lastEntity = useRef(selectedEntity);
  useEffect(() => {
    if (selectedEntity) lastEntity.current = selectedEntity;
  }, [selectedEntity]);
  const eligible = controls.filter(
    (control) =>
      panel?.controls.includes(control.id) &&
      ['slider', 'toggle', 'choice', 'color', 'count', 'text'].includes(control.widget.kind),
  );
  const liveValues = panel ? panelState[panel.id]?.values : undefined;
  const entities = Object.values(doc.entities);
  const shippedEntities = Object.values(shipped.entities);
  const active: PanelChange[] = [];
  const changes: PanelChange[] = [];
  for (const control of eligible) {
    const structuralCount =
      control.widget.kind === 'count' && control.widget.semantics === 'instances' && control.scope === 'prefab';
    const prefab = structuralCount && control.widget.kind === 'count' ? control.widget.prefab : undefined;
    const shippedCandidates = structuralCount
      ? shippedEntities.filter((entity) => !prefab || entity.prefab === prefab)
      : [];
    const candidatePrefabs = new Set(shippedCandidates.map((entity) => entity.prefab));
    const fallback = candidatePrefabs.size === 1 ? shippedCandidates[0] : undefined;
    const selectedContext = controlContext(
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
    if (selectedContext) {
      const value = liveValues?.[control.id];
      active.push({
        ...makePanelChange(control, selectedContext, doc, shipped, propertyBaseline),
        context: value === undefined ? selectedContext : { ...selectedContext, value },
      });
    }

    if (structuralCount) {
      const byPrefab = new Map<string, (typeof entities)[number]>();
      for (const entity of [...entities, ...shippedEntities]) {
        if (!prefab || entity.prefab === prefab) byPrefab.set(entity.prefab, entity);
      }
      for (const entity of byPrefab.values()) {
        const context = controlContext(control, doc, entity);
        if (context) changes.push(makePanelChange(control, context, doc, shipped, propertyBaseline));
      }
    } else if (control.scope === 'global') {
      if (selectedContext) changes.push(makePanelChange(control, selectedContext, doc, shipped, propertyBaseline));
    } else if (control.scope === 'instance') {
      for (const entity of entities) {
        const context = controlContext(control, doc, entity);
        if (context) changes.push(makePanelChange(control, context, doc, shipped, propertyBaseline));
      }
    } else if (control.scope === 'prefab') {
      const seen = new Set<string>();
      for (const entity of entities) {
        if (seen.has(entity.prefab)) continue;
        seen.add(entity.prefab);
        const context = controlContext(control, doc, entity);
        if (context) changes.push(makePanelChange(control, context, doc, shipped, propertyBaseline));
      }
    } else if (entities[0]) {
      const context = controlContext(control, doc, entities[0]);
      if (context) changes.push(makePanelChange(control, context, doc, shipped, propertyBaseline));
    }
  }
  const changed = changes.filter((change) => isPanelChange(change, overrideKeys));
  const visualChanges = visuals?.changed
    ? Math.max(1, Object.values(changedVisuals(visuals.draft, visuals.kept)).filter(Boolean).length)
    : 0;
  const unsaved = changed.length + visualChanges > 0;
  const unsavedRef = useRef(unsaved);
  unsavedRef.current = unsaved;
  const [captured, setCaptured] = useState<{
    panel: Panel['id'];
    image: string;
    root: HTMLElement | null | undefined;
    lighting: NonNullable<typeof visuals>['kept'] | undefined;
  }>();
  const [split, setSplit] = useState(false);
  const panelId = panel?.id;
  const savedLighting = visuals?.kept;
  const savedLook =
    captured && captured.panel === panelId && captured.root === compareRoot && captured.lighting === savedLighting
      ? captured.image
      : undefined;
  const wasUnsaved = useRef(unsaved);
  useEffect(() => {
    // After a save or revert the old still no longer shows the saved values; take a new one before offering Split.
    if (wasUnsaved.current && !unsaved) setCaptured(undefined);
    wasUnsaved.current = unsaved;
  }, [unsaved]);
  useEffect(() => {
    if (!panelId || unsaved || !captureLook) return;
    let current = true;
    const timer = setTimeout(() => {
      captureLook().then(
        (image) => {
          if (current && image && !unsavedRef.current) {
            setCaptured({ panel: panelId, image, root: compareRoot, lighting: savedLighting });
          }
        },
        () => undefined,
      );
    }, SAVED_LOOK_SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [captureLook, compareRoot, panelId, savedLighting, unsaved]);
  useEffect(() => {
    if (!unsaved || !panelId) setSplit(false);
  }, [panelId, unsaved]);
  const selectedChanged = active.filter((change) => isPanelChange(change, overrideKeys));
  const actionGroups = new Map<string, NonNullable<Panel['actions']>>();
  const paletteActions: NonNullable<Panel['actions']> = [];
  const seenActions = new Set<string>();
  for (const action of panel?.actions ?? []) {
    if (seenActions.has(action.id)) continue;
    seenActions.add(action.id);
    if (panel?.id === 'arena' && isPaletteAction(action)) {
      paletteActions.push(action);
    } else {
      const group = action.group || 'Actions';
      actionGroups.set(group, [...(actionGroups.get(group) ?? []), action]);
    }
  }
  if (available.length === 0) return null;
  const busy = readOnly || saving || visuals?.saving === true;
  const controlActions = {
    palette,
    changedIds: new Set(selectedChanged.map(({ context }) => context.control.id)),
    onReset: (id: string) => onRevert(selectedChanged.filter(({ context }) => context.control.id === id)),
    onCommand,
    onInstanceCount,
  };
  const contexts = active.map(({ context }) => context);
  const arenaChoices =
    panel?.id === 'arena' && !arenaLandscape
      ? contexts.filter(({ control }) => control.widget.kind === 'choice' && /^(Count|Placement)$/u.test(control.label))
      : [];
  const enemyAi =
    panel?.id === 'arena' && !arenaLandscape
      ? contexts.find(({ control }) => control.widget.kind === 'toggle' && control.label === 'Enemy AI')
      : undefined;
  const arenaPalette = paletteActions.length > 0 && (
    <ArenaPalette
      actions={paletteActions}
      palette={palette}
      values={liveValues}
      disabled={readOnly}
      side={arenaLandscape}
      countAndPlacement={
        arenaChoices.length > 0 && (
          <div className="dev-arena-choice-row">
            {arenaChoices.map((context) => (
              <DevPanelControl key={context.control.id} context={context} compact="choice" {...controlActions} />
            ))}
          </div>
        )
      }
      enemyAi={enemyAi && <DevPanelControl context={enemyAi} {...controlActions} />}
      onAction={onAction}
    />
  );
  return (
    <div className="dev-panel-host">
      <GlassEditorRail
        className="dev-panel-picks"
        picks={[
          ...available.map(({ id }) => ({
            id,
            label: labels[id],
            icon: <DevPanelIcon id={id} />,
            active: id === 'map' ? navigation.mapOpen : id === panel?.id,
            onPick: () => {
              navigation.closeChat();
              if (id === 'map') {
                setSelected(undefined);
                navigation.map();
              } else {
                navigation.closeMap();
                setSelected(id === panel?.id ? undefined : id);
              }
            },
          })),
          {
            id: 'chat',
            label: 'Chat',
            icon: <DevPanelIcon id="chat" />,
            active: navigation.chatOpen,
            onPick: () => {
              setSelected(undefined);
              navigation.closeMap();
              navigation.chat();
            },
          },
        ]}
      />
      {panel && (
        <DevPanel
          key={panel.id}
          panelRef={panelRef}
          title={labels[panel.id]}
          layout={panel.id === 'arena' || panel.id === 'visuals' ? panel.id : undefined}
          changed={changed.length + visualChanges}
          saving={busy}
          saveDisabled={saveDisabled || (!!visualChanges && !lighting?.onSave)}
          error={visuals?.error ?? error}
          onRevert={() => {
            if (visuals?.changed) visuals.revert();
            if (changed.length > 0) onRevert(changed);
          }}
          onSave={() => {
            if (visuals?.changed) void visuals.save(changed);
            else if (changed.length > 0) onSave(changed);
          }}
          compare={panel.id === 'visuals' && savedLook && compareRoot ? { on: split, onChange: setSplit } : undefined}
          sideControls={arenaLandscape ? arenaPalette : undefined}
        >
          <fieldset className="dev-panel-fields" disabled={busy}>
            {!arenaLandscape && arenaPalette}
            {visuals && <VisualsControls lighting={visuals} />}
            <DevPanelControls
              contexts={
                arenaPalette
                  ? contexts.filter((context) => context !== enemyAi && !arenaChoices.includes(context))
                  : contexts
              }
              {...controlActions}
              layout={panel.id === 'arena' ? 'arena' : undefined}
            />
          </fieldset>
          {[...actionGroups].map(([group, actions]) => (
            <GlassEditorControlGroup label={group} key={group}>
              {actions.map((action) => (
                <GlassButton size="sm" key={action.id} disabled={readOnly} onClick={() => onAction(action.id)}>
                  {action.label}
                </GlassButton>
              ))}
            </GlassEditorControlGroup>
          ))}
        </DevPanel>
      )}
      {panel?.id === 'visuals' && split && unsaved && savedLook && compareRoot ? (
        <SplitCompare before={savedLook} root={compareRoot} panelRef={panelRef} />
      ) : null}
    </div>
  );
}

function makePanelChange(
  control: ControlDecl,
  context: ControlContext,
  doc: DesignDoc,
  shipped: DesignDoc,
  propertyBaseline: DesignDoc,
): PanelChange {
  if (
    control.widget.kind === 'count' &&
    control.widget.semantics === 'instances' &&
    control.scope === 'prefab' &&
    context.prefab
  ) {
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
    return {
      context,
      values: [{ targets: entityIds, value: current.length }],
      resets: [],
      baseValues: {},
      structural: { controlId: control.id, prefab: context.prefab, entityIds },
    };
  }
  const targets = context.targets === 'global' ? ['global' as const] : context.targets;
  const values = targets.map((id) => {
    const current =
      id === 'global' ? context : controlContext({ ...control, scope: 'instance' }, doc, doc.entities[id]);
    return { targets: id === 'global' ? ('global' as const) : [id], value: current ? current.value : control.default };
  });
  const baseValues: Record<string, unknown> = {};
  const effectiveBaseValues: Record<string, unknown> = {};
  const resets: EditorCommand[] = targets.map((id) => {
    baseValues[`${control.id}@${id}`] =
      id === 'global' ? propertyBaseline.globals[control.id] : propertyBaseline.entities[id]?.props[control.id];
    const baselineContext =
      id === 'global'
        ? controlContext(control, propertyBaseline, undefined)
        : controlContext({ ...control, scope: 'instance' }, propertyBaseline, propertyBaseline.entities[id]);
    effectiveBaseValues[`${control.id}@${id}`] = baselineContext?.value ?? control.default;
    return { op: 'reset', control: control.id, targets: id === 'global' ? 'global' : [id] };
  });
  return { context, values, resets, baseValues, effectiveBaseValues };
}

function isPanelChange(
  { context, values, baseValues, effectiveBaseValues, structural }: PanelChange,
  overrideKeys: string[],
): boolean {
  if (structural) return structural.entityIds.length > 0;
  if (context.control.widget.kind === 'count' && context.control.widget.semantics === 'instances') return false;
  return values.some((value) => {
    const key = `${context.control.id}@${value.targets === 'global' ? 'global' : value.targets[0]}`;
    if (overrideKeys.includes(key)) return true;
    const base = effectiveBaseValues?.[key] ?? baseValues[key];
    return JSON.stringify(value.value) !== JSON.stringify(base === undefined ? context.control.default : base);
  });
}
