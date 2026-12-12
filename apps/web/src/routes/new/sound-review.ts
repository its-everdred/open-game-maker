import type { SoundRatings } from '../../components/asset-browser/AssetBrowser';
import { api } from '../../lib/api/client';

/** Persist explicit negative reviews using the same idempotent operation as the in-game asset browser. */
export async function saveSoundDislikes(gameId: string, ratings: SoundRatings): Promise<void> {
  const byNote = new Map<string, string[]>();
  for (const { id, kind, note = '' } of Object.values(ratings)) {
    if (kind !== 'avoid') continue;
    const batch = byNote.get(note);
    if (batch) batch.push(id);
    else byNote.set(note, [id]);
  }
  const path = `/games/${encodeURIComponent(gameId)}/assets/allowlist/dislikes`;
  for (const [note, ids] of byNote) {
    for (let start = 0; start < ids.length; start += 100) {
      await api(path, {
        method: 'POST',
        json: { ids: ids.slice(start, start + 100), source: 'New Game', ...(note ? { note } : {}) },
      });
    }
  }
}
