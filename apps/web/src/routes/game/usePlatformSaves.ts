import { useEffect, useRef, useState } from 'react';

import type { SaveData, SaveListQuery, SaveSlot } from '@ogm/contracts/browser';
import { BridgeError } from '@ogm/iframe-bridge';

import {
  getOptionalSaves,
  getSave,
  putSave,
  type OptionalCapability,
  type SaveContext,
} from '../../features/editor/api';
import type { GameFrameController } from '../../features/editor/frame';
import { saveSlotLoadable, storeSaveWrite, type SaveSlotId, type SaveWrite } from '../../features/editor/hud/saves';

export type PlatformSaveApi = {
  list(gameId: string, query?: SaveListQuery): Promise<OptionalCapability<{ slots: SaveSlot[] }>>;
  read(gameId: string, slotId: SaveSlotId, revision?: number): Promise<SaveData<unknown>>;
  write: SaveWrite;
};

type PlatformSavesOptions = {
  frame: GameFrameController;
  gameId: string;
  paused: boolean;
  saves: boolean;
  saveWritesDisabled: boolean;
  manualLoadDisabled: boolean;
  setCloseLocked?(locked: boolean): void;
  onSavePersisted?(save: SaveData<unknown>, restored?: boolean): void;
  saveSchema?: number;
  migratesFrom?: number;
  saveContext: SaveContext;
  saveApi?: PlatformSaveApi;
  toast(message: string): void;
};

const defaultSaveApi: PlatformSaveApi = { list: getOptionalSaves, read: getSave, write: putSave };

/** The list request facts for the running build; without its schema the API compares each slot with its own head. */
function listQuery(saveSchema: number | undefined, migratesFrom: number | undefined): SaveListQuery | undefined {
  if (saveSchema === undefined) return undefined;
  return migratesFrom === undefined ? { schema: saveSchema } : { schema: saveSchema, migratesFrom };
}

export function usePlatformSaves({
  frame,
  gameId,
  paused,
  saves,
  saveWritesDisabled,
  manualLoadDisabled,
  setCloseLocked,
  onSavePersisted,
  saveSchema,
  migratesFrom,
  saveContext,
  saveApi = defaultSaveApi,
  toast,
}: PlatformSavesOptions) {
  const [slots, setSlots] = useState<SaveSlot[]>();
  const savesAvailable = slots !== undefined;
  const [saveBusy, setSaveBusy] = useState(false);
  const saveAction = useRef<'load' | 'write' | undefined>(undefined);
  const slotsRef = useRef(slots);
  const saveContextRef = useRef(saveContext);
  const saveQueueRef = useRef(Promise.resolve());
  const pauseSave = useRef<{ payload?: SaveData<unknown> } | undefined>(undefined);
  slotsRef.current = slots;
  saveContextRef.current = saveContext;

  useEffect(() => {
    if (!paused) return;
    pauseSave.current = {};
    return () => {
      pauseSave.current = undefined;
    };
  }, [frame, paused]);

  useEffect(() => {
    if (!saves) {
      setSlots(undefined);
      return;
    }
    let active = true;
    void saveApi
      .list(gameId, listQuery(saveSchema, migratesFrom))
      .then((result) => {
        if (!active) return;
        setSlots(result.available ? result.value.slots : undefined);
      })
      .catch(() => {
        if (active) toast('Saves unavailable');
      });
    return () => {
      active = false;
    };
  }, [gameId, migratesFrom, saveApi, saveSchema, saves, toast]);

  useEffect(() => {
    let active = true;
    const stopSave =
      savesAvailable && !saveWritesDisabled
        ? frame.onSaveWrite((payload) => {
            // Restoring can emit a migrated save. The load transaction persists the confirmed payload itself.
            if (saveAction.current === 'load') return;
            if (pauseSave.current && (payload as { reason?: unknown }).reason === 'pause') {
              pauseSave.current.payload = payload;
            }
            const context = saveContextRef.current;
            saveQueueRef.current = saveQueueRef.current
              .then(async () => {
                try {
                  await storeSaveWrite(gameId, 'auto', payload, slotsRef.current ?? [], saveApi.write, context);
                  onSavePersisted?.(payload);
                } finally {
                  // A write whose response was lost may still have landed: reread the heads either way.
                  const result = await saveApi.list(gameId, listQuery(saveSchema, migratesFrom));
                  if (active) {
                    const nextSlots = result.available ? result.value.slots : undefined;
                    slotsRef.current = nextSlots;
                    setSlots(nextSlots);
                    if (!result.available) toast('Saves unavailable');
                  }
                }
              })
              .catch(() => toast('Save failed'));
          })
        : () => undefined;
    return () => {
      active = false;
      stopSave();
    };
  }, [frame, gameId, migratesFrom, onSavePersisted, saveApi, saveSchema, savesAvailable, saveWritesDisabled, toast]);

  const runSaveAction = async (action: 'load' | 'write', perform: () => Promise<void>) => {
    if (saveAction.current) return;
    saveAction.current = action;
    setCloseLocked?.(true);
    setSaveBusy(true);
    const transaction = saveQueueRef.current.then(perform).finally(async () => {
      // An uncertain write may have landed. Refresh before the next queued save uses these heads.
      try {
        const result = await saveApi.list(gameId, listQuery(saveSchema, migratesFrom));
        const nextSlots = result.available ? result.value.slots : undefined;
        slotsRef.current = nextSlots;
        setSlots(nextSlots);
        if (!result.available) toast('Saves unavailable');
      } catch {
        toast('Saves unavailable');
      }
    });
    saveQueueRef.current = transaction.catch(() => undefined);
    try {
      await transaction;
    } catch {
      toast(action === 'load' ? 'Load failed' : 'Save failed');
      return;
    } finally {
      saveAction.current = undefined;
      setCloseLocked?.(false);
      setSaveBusy(false);
    }
    if (action === 'write') toast('Saved');
    return true;
  };

  const load = async (id: SaveSlotId, revision: number) => {
    if (manualLoadDisabled) return;
    const slot = slots?.find((candidate) => candidate.slotId === id);
    if (!slot) return;
    const source =
      revision === slot.headRevision ? slot : slot.earlierRevisions?.find((item) => item.revision === revision);
    if (!saveSlotLoadable(source)) return;
    const context = saveContextRef.current;
    return runSaveAction('load', async () => {
      const saved = await saveApi.read(gameId, id, revision);
      if (pauseSave.current) pauseSave.current.payload = undefined;
      const restored = await frame.restoreSave(saved);
      const payload =
        restored.saveSchemaVersion === saved.saveSchemaVersion ? restored : { ...restored, reason: 'migration' };
      const latest = await saveApi.list(gameId, listQuery(saveSchema, migratesFrom));
      if (!latest.available) throw new Error('saves unavailable');
      await storeSaveWrite(gameId, 'auto', payload, latest.value.slots, saveApi.write, context);
      onSavePersisted?.(restored, true);
      frame.confirmSaveRecovery();
    });
  };

  const save = (id: SaveSlotId) => {
    const capture = frame.captureSave;
    if (saveWritesDisabled || !capture || !slots) return;
    const context = saveContextRef.current;
    void runSaveAction('write', async () => {
      const captured = await capture().catch((error: unknown) => {
        // Older builds do not answer save.capture. Only reuse a save from this pause.
        if (error instanceof BridgeError && error.code === 'timeout' && pauseSave.current?.payload) {
          return pauseSave.current.payload;
        }
        throw error;
      });
      const snapshot = { ...captured, reason: 'manual' };
      // A manual slot must still have the head the player chose. Auto may advance in our own queue.
      await storeSaveWrite(
        gameId,
        id,
        snapshot,
        id === 'auto' ? (slotsRef.current ?? []) : slots,
        saveApi.write,
        context,
      );
      if (id === 'auto') onSavePersisted?.(snapshot);
    });
  };

  return { slots, busy: saveBusy, load, save };
}
