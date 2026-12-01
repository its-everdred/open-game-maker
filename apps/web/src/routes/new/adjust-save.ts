import { api } from '../../lib/api/client';
import { resolveAdjustAssets, type AdjustInventoryAsset } from './adjust-resolve';
import type { AdjustSelection } from './adjust-selection';

export type AdjustSaveState = {
  baseline?: Set<string>;
  added: Set<string>;
  removed: Set<string>;
  pending: Set<string>;
};
export const emptyAdjustSaveState = (): AdjustSaveState => ({
  added: new Set(),
  removed: new Set(),
  pending: new Set(),
});

/** Apply explicit choices in bounded batches. Each request is idempotent, so a failed save can be retried. */
export async function saveAdjustSelection(
  gameId: string,
  selection: AdjustSelection,
  inventory: readonly AdjustInventoryAsset[],
  request: typeof api = api,
  state: AdjustSaveState = emptyAdjustSaveState(),
): Promise<void> {
  const choices = resolveAdjustAssets(selection, inventory);
  if (!state.baseline && !choices.want.length && !choices.avoid.length) return;
  const path = `/games/${encodeURIComponent(gameId)}/assets/allowlist`;
  if (!state.baseline) {
    const existing = await request<{ assets: { id: string }[] }>(path);
    state.baseline = new Set(existing.assets.map(({ id }) => id));
  }
  const baseline = state.baseline;
  if (state.pending.size) {
    const current = await request<{ assets: { id: string }[] }>(path);
    const present = new Set(current.assets.map(({ id }) => id));
    for (const id of state.pending) {
      if (!baseline.has(id) && present.has(id)) state.added.add(id);
      else state.added.delete(id);
      if (baseline.has(id) && !present.has(id)) state.removed.add(id);
      else state.removed.delete(id);
    }
    state.pending.clear();
  }
  const wanted = new Set(choices.want);
  const avoided = new Set(choices.avoid);
  const removals = [...new Set([...choices.avoid, ...[...state.added].filter((id) => !wanted.has(id))])];
  const additions = [...new Set([...choices.want, ...[...state.removed].filter((id) => !avoided.has(id))])].filter(
    (id) => !state.added.has(id) && (!baseline.has(id) || state.removed.has(id)),
  );
  for (const [method, ids] of [
    ['DELETE', removals],
    ['POST', additions],
  ] as const) {
    for (let start = 0; start < ids.length; start += 100) {
      const batch = ids.slice(start, start + 100);
      for (const id of batch) state.pending.add(id);
      await request(path, { method, json: { ids: batch } });
      for (const id of batch) {
        state.pending.delete(id);
        if (method === 'POST') {
          if (baseline.has(id)) state.removed.delete(id);
          else state.added.add(id);
        } else {
          if (baseline.has(id)) state.removed.add(id);
          state.added.delete(id);
        }
      }
    }
  }
}
