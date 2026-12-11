import { Outbox, SaveClient } from '@gm/sdk/saves';
import {
  isSaveBytes,
  sameImportedSaveCompatibility,
  savesPath,
  unpackImportedSave,
  type GameManifest,
  type SaveData,
  type SaveListQuery,
  type SaveSlot,
} from '@ogm/contracts/browser';

import {
  getOptionalSaves,
  getSave,
  saveDeviceId,
  saveReason,
  tabId,
  type OptionalCapability,
  type SaveContext,
} from '../../features/editor/api';
import type { SaveSlotId } from '../../features/editor/hud/saves';
import { ApiError } from '../../lib/api/client';
import { pushToast } from '../../lib/notify/slice';

export async function assertImportedSaveCompatible(
  save: SaveData<unknown>,
  manifest: Pick<GameManifest, 'importedSave' | 'importedSaveMigratesFrom' | 'migratesFrom'>,
  allowMigration = true,
): Promise<void> {
  if (!isSaveBytes(save.data)) return;
  const bundle = await unpackImportedSave(save.data);
  const current = manifest.importedSave && sameImportedSaveCompatibility(bundle.compatibility, manifest.importedSave);
  const predecessor =
    allowMigration &&
    save.saveSchemaVersion === manifest.migratesFrom &&
    manifest.importedSaveMigratesFrom?.some((expected) =>
      sameImportedSaveCompatibility(bundle.compatibility, expected),
    );
  if (bundle.saveSchemaVersion !== save.saveSchemaVersion || (!current && !predecessor))
    throw new Error('imported save incompatible');
}

/** The player's account-bound outbox. Each upload reacquires the ordinary play lease before replay. */
export class PlayerSaves {
  private clientPromise?: Promise<SaveClient<unknown>>;
  private closed = false;
  private notifiedOffline = false;
  private manifest?: GameManifest;

  constructor(private readonly scope: { userId: string; gameId: string; branch: string; buildId: string }) {}

  private client(): Promise<SaveClient<unknown>> {
    this.clientPromise ??= Outbox.open('ogm-saves-v2').then((outbox) => {
      if (this.closed) {
        outbox.close();
        throw new Error('save client closed');
      }
      return new SaveClient({
        baseUrl: '/api/v1',
        userId: this.scope.userId,
        gameId: this.scope.gameId,
        deviceId: saveDeviceId(),
        tabId,
        branchId: this.scope.branch,
        buildId: this.scope.buildId,
        outbox,
        fetch: this.fetchWithLease,
        onState: (_slot, state) => {
          if (state === 'queued' && !this.notifiedOffline) {
            this.notifiedOffline = true;
            pushToast('Saved on this device; waiting to sync');
          } else if (state === 'saved_cloud') this.notifiedOffline = false;
          else if (state === 'quota') pushToast('Save storage is full');
          else if (state === 'conflict') pushToast('A local save conflicts with the cloud copy');
        },
      });
    });
    return this.clientPromise;
  }

  private readonly fetchWithLease: typeof globalThis.fetch = async (path, init) => {
    if (init?.method === 'PUT') {
      const headers = new Headers(init.headers);
      const key = headers.get('idempotency-key') ?? '';
      const deviceId = key.slice(0, key.lastIndexOf(':'));
      const lease = await fetch(`/api/v1${savesPath(this.scope.gameId)}/lease`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json', 'x-save-user': this.scope.userId },
        body: JSON.stringify({ deviceId, tabId }),
      });
      if (lease.status === 409) return new Response(lease.body, { status: 423, headers: lease.headers });
      if (!lease.ok) return lease;
    }
    return fetch(path, { ...init, credentials: 'include' });
  };

  async start(): Promise<void> {
    this.closed = false;
    await (await this.client()).start();
  }

  async local(slotId: SaveSlotId) {
    return (await this.client()).loadLocal(slotId);
  }

  forManifest(manifest: GameManifest): this {
    this.manifest = manifest;
    return this;
  }

  cloudList(query?: SaveListQuery): Promise<OptionalCapability<{ slots: SaveSlot[] }>> {
    return getOptionalSaves(this.scope.gameId, query, this.scope.userId);
  }

  readonly list = async (
    _gameId: string,
    query?: SaveListQuery,
  ): Promise<OptionalCapability<{ slots: SaveSlot[] }>> => {
    try {
      return await this.cloudList(query);
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) throw error;
      const slots: SaveSlot[] = [];
      for (const local of await (await this.client()).loadLocalSlots()) {
        const { slotId } = local;
        const schema = local.save.saveSchemaVersion;
        const status =
          query === undefined || query.schema === schema
            ? 'ok'
            : query.schema < schema
              ? 'incompatible_after_rollback'
              : query.migratesFrom === schema
                ? 'needs_migration'
                : 'unsupported_old';
        slots.push({
          userId: this.scope.userId,
          gameId: this.scope.gameId,
          slotId,
          kind: slotId === 'auto' ? 'auto' : 'manual',
          headRevision: local.headRevision,
          status,
        });
      }
      return { available: true, value: { slots } };
    }
  };

  readonly read = async (_gameId: string, slotId: SaveSlotId): Promise<SaveData<unknown>> => {
    const local = await this.local(slotId);
    const save = local?.save ?? (await getSave(this.scope.gameId, slotId, this.scope.userId));
    if (isSaveBytes(save.data)) {
      if (!this.manifest) throw new Error('save manifest unavailable');
      await assertImportedSaveCompatible(save, this.manifest);
    }
    return save;
  };

  readonly write = async (
    gameId: string,
    slotId: SaveSlotId,
    save: SaveData<unknown>,
    headRevision: number | undefined,
    context: SaveContext,
  ): Promise<unknown> => {
    if (gameId !== this.scope.gameId || context.branch !== this.scope.branch || context.buildId !== this.scope.buildId)
      throw new Error('save context changed');
    if (isSaveBytes(save.data)) {
      if (!this.manifest?.importedSave) throw new Error('save manifest unavailable');
    }
    const reason = saveReason(save);
    const result = await (
      await this.client()
    ).put(
      slotId,
      { ...save, reason },
      {
        ifMatch: headRevision,
        ...(reason === 'hidden' ? { hidden: true } : {}),
        ...(isSaveBytes(save.data) ? { expectedCompatibility: this.manifest!.importedSave } : {}),
        ...(reason === 'migration' && headRevision ? { migratedFromRevision: headRevision } : {}),
      },
    );
    if (
      result.state === 'conflict' ||
      result.state === 'read_only' ||
      result.state === 'quota' ||
      result.state === 'invalid'
    )
      throw new Error(`save ${result.state}`);
    return result;
  };

  dispose(): void {
    this.closed = true;
    queueMicrotask(() => {
      if (this.closed) void this.clientPromise?.then((client) => client.dispose()).catch(() => undefined);
    });
  }
}
