import { schema } from '@ogm/db';
import { describe, expect, it } from 'vitest';

import { allowanceRemaining, familyDayTotal } from '../../src/budget/allowance.js';
import { energySource } from '../../src/energy/source.js';
import { makeDeps } from '../helpers.js';
import { ids, worked } from './fixture.js';

describe('draft spend reservations', () => {
  it('does not reset a user’s existing job allowance when moving between family time zones', () => {
    const deps = worked();
    deps.db
      .insert(schema.families)
      .values({ id: 'new-family', name: 'New', ownerUserId: 'other-owner', createdAt: '2026-10-31T00:00:00Z' })
      .run();
    const result = allowanceRemaining({
      db: deps.db,
      familyId: 'new-family',
      userId: ids.creator,
      now: new Date('2026-11-01T01:00:00Z'),
      defaults: { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'UTC' },
    });
    expect(result.remainingMicroUsd).toBe(2_000_000);
  });
  it('charges concurrent and cross-reset drafts until the day after confirmed stop', () => {
    const deps = makeDeps();
    const familyId = 'family';
    deps.db
      .insert(schema.families)
      .values({ id: familyId, name: 'Family', ownerUserId: 'u', createdAt: '2026-11-01T00:00:00Z' })
      .run();
    deps.db
      .insert(schema.draftBudget)
      .values([
        { draftId: 'active', familyId, userId: 'u', capMicroUsd: 2_000_000, startedAt: '2026-11-01T10:00:00Z' },
        {
          draftId: 'stopped',
          familyId,
          userId: 'u',
          capMicroUsd: 1_000_000,
          startedAt: '2026-11-01T10:00:00Z',
          settledAt: '2026-11-02T10:00:00Z',
        },
        { draftId: 'other', familyId, userId: 'v', capMicroUsd: 500_000, startedAt: '2026-11-02T10:00:00Z' },
      ])
      .run();
    const defaults = { dailyAllowanceMicroUsd: 5_000_000, resetZone: 'UTC' };
    const remaining = (day: string) =>
      allowanceRemaining({ db: deps.db, familyId, userId: 'u', now: new Date(day), defaults }).remainingMicroUsd;
    expect(remaining('2026-11-02T12:00:00Z')).toBe(2_000_000);
    expect(familyDayTotal(deps.db, familyId, new Date('2026-11-02T12:00:00Z'), defaults)).toBe(3_500_000);
    expect(energySource({ db: deps.db, zone: 'UTC' }).snapshot(new Date('2026-11-02T12:00:00Z')).usage).toMatchObject({
      day: 3_500_000,
      week: 3_500_000,
      month: 3_500_000,
    });
    expect(remaining('2026-11-03T12:00:00Z')).toBe(3_000_000);
    deps.db
      .insert(schema.families)
      .values({ id: 'other-family', name: 'Other', ownerUserId: 'other-owner', createdAt: '2026-11-01T00:00:00Z' })
      .run();
    expect(
      allowanceRemaining({
        db: deps.db,
        familyId: 'other-family',
        userId: 'u',
        now: new Date('2026-11-03T12:00:00Z'),
        defaults,
      }).remainingMicroUsd,
    ).toBe(3_000_000);
  });
});
