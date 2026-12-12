import { describe, expect, it } from 'vitest';

import { AssetDecisions, updateAssetDecisions } from '../src/asset-decisions.js';

describe('game asset decisions', () => {
  it('keeps the latest explicit state with its time, note, and source card', () => {
    const first = {
      id: 't1:pack/track@1',
      state: 'disliked' as const,
      at: '2026-12-11T20:00:00.000Z',
      decidedBy: 'creator',
      note: 'Too loud',
      sourceCard: 'review-42',
    };
    const second = { ...first, state: 'allowed' as const, at: '2026-12-11T21:00:00.000Z' };
    expect(updateAssetDecisions({ version: 1, assets: [first] }, [second])).toEqual({ version: 1, assets: [second] });
  });

  it('rejects duplicate IDs and invalid timestamps', () => {
    const item = { id: 'a', state: 'not-yet', at: '2026-12-11T20:00:00.000Z', decidedBy: 'creator' };
    expect(AssetDecisions.safeParse({ version: 1, assets: [item, item] }).success).toBe(false);
    expect(AssetDecisions.safeParse({ version: 1, assets: [{ ...item, at: 'yesterday' }] }).success).toBe(false);
  });
});
