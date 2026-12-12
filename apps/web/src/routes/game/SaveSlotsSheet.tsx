import type { SaveSlot } from '@ogm/contracts/browser';

import { GlassSaveHistory, GlassSaveSheet, GlassSaveSlot } from '../../components/glass';
import { saveSlotLabel, saveSlotLoadable, saveSlotOptions, type SaveSlotId } from '../../features/editor/hud/saves';

const statusLabels = {
  ok: undefined,
  needs_migration: 'Updates on load',
  unsupported_old: 'Too old',
  incompatible_after_rollback: 'Newer version',
} satisfies Record<SaveSlot['status'], string | undefined>;

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const monthDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const yearMonthDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function SaveTime({ savedAt, now }: { savedAt: string; now: Date }) {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const lastWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  let text: string;
  if (date >= today && date <= now) text = `Today, ${clock.format(date)}`;
  else if (date >= yesterday && date < today) text = `Yesterday, ${clock.format(date)}`;
  else if (date >= lastWeek && date < today) text = `${weekday.format(date)}, ${clock.format(date)}`;
  else text = (date.getFullYear() === now.getFullYear() ? monthDay : yearMonthDay).format(date);
  return (
    <time dateTime={savedAt} title={date.toLocaleString()}>
      {text}
    </time>
  );
}

function BuildLabel({ buildId }: { buildId: string }) {
  if (buildId.length <= 12) return buildId;
  return (
    <span title={buildId}>
      <span aria-hidden="true">…{buildId.slice(-8)}</span>
      <span className="sr">Build {buildId}</span>
    </span>
  );
}

function RevisionLabel({ buildId, revision }: { buildId?: string; revision: number }) {
  return (
    <>
      {buildId && (
        <>
          <BuildLabel buildId={buildId} /> ·{' '}
        </>
      )}
      revision {revision}
    </>
  );
}

function marker(id: SaveSlotId): string {
  return id === 'auto' ? 'A' : id;
}

export function SaveSlotsSheet({
  slots,
  detailSlot,
  busy,
  loadDisabled,
  saveDisabled,
  onOpenSlot,
  onLoad,
  onSave,
  onBack,
  onClose,
  onEscape,
}: {
  slots: readonly SaveSlot[];
  detailSlot?: SaveSlotId;
  busy?: boolean;
  loadDisabled?: boolean;
  saveDisabled?: boolean;
  onOpenSlot(id: SaveSlotId): void;
  onLoad(id: SaveSlotId, revision: number): void;
  onSave(id: SaveSlotId): void;
  onBack(): void;
  onClose(): void;
  onEscape?(): void;
}) {
  const now = new Date();
  const selected = slots.find((slot) => slot.slotId === detailSlot);
  const detail = detailSlot === undefined ? undefined : saveSlotLabel(detailSlot);
  const canWrite = !busy && !saveDisabled;

  function loadAction(id: SaveSlotId, slot: SaveSlot | undefined) {
    if (!slot) return undefined;
    return {
      label: `Load ${saveSlotLabel(id)}`,
      disabled: busy || loadDisabled || !saveSlotLoadable(slot),
      run: () => onLoad(id, slot.headRevision),
    };
  }

  return (
    <GlassSaveSheet
      title={detail ?? 'Saves'}
      className="platform-pause-dialog"
      backdropClassName="platform-pause-shade"
      onBack={detailSlot === undefined ? undefined : onBack}
      onClose={onClose}
      onEscape={detailSlot === undefined ? onEscape : onBack}
      busy={busy}
    >
      {loadDisabled && <p className="ogm-save-notice">Update game to load</p>}
      {detailSlot === undefined ? (
        <div role="group" aria-label="Save slots" data-part="slots">
          {saveSlotOptions(slots).map(({ id, slot }) => {
            const name = saveSlotLabel(id);
            const state = !slot ? 'empty' : saveSlotLoadable(slot) ? undefined : 'unavailable';
            return (
              <GlassSaveSlot
                key={id}
                data-part={`slot-${id}`}
                marker={marker(id)}
                title={slot?.label || name}
                detail={
                  slot ? (
                    <>
                      {slot.savedAt && <SaveTime savedAt={slot.savedAt} now={now} />}
                      {slot.savedAt && slot.buildId && ' · '}
                      {slot.buildId && <BuildLabel buildId={slot.buildId} />}
                    </>
                  ) : (
                    'Empty'
                  )
                }
                state={state}
                status={slot ? statusLabels[slot.status] : undefined}
                open={{ label: `Open ${name}`, disabled: busy, run: () => onOpenSlot(id) }}
                save={{ label: `Save to ${name}`, disabled: !canWrite, run: () => onSave(id) }}
                load={loadAction(id, slot)}
                spatial
              />
            );
          })}
        </div>
      ) : (
        <>
          <GlassSaveSlot
            data-part="current"
            marker={marker(detailSlot)}
            title={selected ? selected.savedAt ? <SaveTime savedAt={selected.savedAt} now={now} /> : detail : 'Empty'}
            detail={
              selected ? <RevisionLabel buildId={selected.buildId} revision={selected.headRevision} /> : undefined
            }
            status={selected ? statusLabels[selected.status] : undefined}
            state={!selected ? 'empty' : saveSlotLoadable(selected) ? undefined : 'unavailable'}
            save={{ label: 'Save here', disabled: !canWrite, run: () => onSave(detailSlot) }}
            load={loadAction(detailSlot, selected)}
            expanded
            spatial
          />
          <GlassSaveHistory
            entries={(selected?.earlierRevisions ?? [])
              .filter(saveSlotLoadable)
              .map(({ revision, buildId, savedAt }) => ({
                id: revision,
                title: <SaveTime savedAt={savedAt} now={now} />,
                detail: <RevisionLabel buildId={buildId} revision={revision} />,
                load: {
                  label: `Load revision ${revision}`,
                  disabled: busy || loadDisabled,
                  run: () => onLoad(detailSlot, revision),
                },
              }))}
            spatial
          />
        </>
      )}
    </GlassSaveSheet>
  );
}
