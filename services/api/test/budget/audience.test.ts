import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asUser, installUsers, makeApp } from '../helpers.js';
import { ids, NOW, plan, worked } from './fixture.js';

// core#2323: micro-dollar fields reach budget admins only; members read the instance's unit.
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
afterEach(() => vi.useRealTimers());

const PLAYER = 'u_18000000-0000-4000-8000-000000000004';

function usdKeys(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => usdKeys(item, `${path}[${index}]`));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => [
    ...(/usd/i.test(key) ? [`${path}.${key}`] : []),
    ...usdKeys(item, `${path}.${key}`),
  ]);
}

async function setup() {
  const deps = worked();
  installUsers(deps, [
    { kind: 'user', userId: PLAYER, platformRole: 'none', capability: 'player', email: 'p@example.test' },
  ]);
  // Explicit allowances make the daily cap bind: the creator has 2000000 left after the running job, the admin 3000000.
  deps.db
    .insert(schema.allowances)
    .values([
      { userId: ids.creator, dailyMicroUsd: 5_000_000 },
      { userId: ids.admin, dailyMicroUsd: 3_000_000 },
    ])
    .run();
  return makeApp(deps);
}

type App = Awaited<ReturnType<typeof makeApp>>['app'];
const get = (app: App, as: string, path: string) => app.request(`/api/v1${path}`, { headers: asUser(as) });
const post = (app: App, as: string, path: string, body: unknown) =>
  app.request(`/api/v1${path}`, {
    method: 'POST',
    headers: { ...asUser(as), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
// A medium change reserves 4000000, more than either has left today: refused with 402.
const overBudget = { gameId: ids.game, branchId: 'main', kind: 'feature', complexity: 2, plan, start: 'now' };

describe('budget audience', () => {
  it('sends a player no micro-dollar field from the allowance status', async () => {
    const { app } = await setup();
    const response = await get(app, PLAYER, '/budget/status');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(usdKeys(body)).toEqual([]);
    expect(body).toMatchObject({ units: expect.any(Number), label: 'energy' });
  });

  it('sends a maker units only from status, estimate, jobs and an admission refusal', async () => {
    const { app } = await setup();
    const status = await (await get(app, ids.creator, '/budget/status')).json();
    expect(status).toMatchObject({ units: 20, label: 'energy', unitLabel: 'energy' });
    const estimate = await (
      await post(app, ids.creator, '/budget/estimate', { gameId: ids.game, summary: 'add three new enemies' })
    ).json();
    expect(estimate).toMatchObject({ rangeUnits: [40, 90] });
    const list = await (await get(app, ids.creator, `/jobs?gameId=${ids.game}`)).json();
    const active = await (await get(app, ids.creator, '/jobs?state=active')).json();
    const detail = await (await get(app, ids.creator, `/jobs/${ids.running}`)).json();
    expect(detail).toMatchObject({ reservationUnits: 30, usageUnits: 0, reservation: { sizeClass: 'medium' } });
    const refused = await post(app, ids.creator, '/jobs', overBudget);
    expect(refused.status).toBe(402);
    const refusal = await refused.json();
    expect(refusal).toMatchObject({ error: 'allowance_exceeded', remainingUnits: 20 });
    expect(usdKeys({ status, estimate, list, active, detail, refusal })).toEqual([]);
  });

  it('still sends an admin the micro-dollar fields beside the units', async () => {
    const { app } = await setup();
    const status = await (await get(app, ids.admin, '/budget/status')).json();
    expect(status).toMatchObject({ remainingMicroUsd: expect.any(Number), units: expect.any(Number) });
    const detail = await (await get(app, ids.admin, `/jobs/${ids.running}`)).json();
    expect(detail).toMatchObject({
      reservation: { amountMicroUsd: 3_000_000 },
      reservationUnits: 30,
      hardCapMicroUsd: 3_000_000,
      usageMicroUsd: 0,
    });
    const refused = await post(app, ids.admin, '/jobs', overBudget);
    expect(refused.status).toBe(402);
    expect(await refused.json()).toMatchObject({
      remainingMicroUsd: expect.any(Number),
      remainingUnits: expect.any(Number),
    });
  });

  it('preserves small unit amounts and allowance increases for member readers', async () => {
    const deps = worked();
    deps.db.insert(schema.allowances).values({ userId: ids.creator, dailyMicroUsd: 5_000_000 }).run();
    deps.db
      .update(schema.jobs)
      .set({
        reservation: JSON.stringify({ amountMicroUsd: 1_000, sizeClass: 'medium', confidence: 'low' }),
        usageMicroUsd: 50,
      })
      .where(eq(schema.jobs.id, ids.running))
      .run();
    const { app } = await makeApp(deps);

    const refusal = await post(app, ids.creator, '/jobs', overBudget);
    expect(refusal.status).toBe(402);
    const refused = await refusal.json();
    expect(refused.remainingUnits).toBe(20);

    const detail = await (await get(app, ids.creator, `/jobs/${ids.running}`)).json();
    expect(detail).toMatchObject({ reservationUnits: 0.01, usageUnits: 0.0005 });
    const list = await (await get(app, ids.creator, '/jobs?state=active')).json();
    expect(list.jobs).toEqual([expect.objectContaining({ reservationUnits: 0.01, usageUnits: 0.0005 })]);

    deps.db
      .update(schema.allowances)
      .set({ dailyMicroUsd: 5_001_000 })
      .where(eq(schema.allowances.userId, ids.creator))
      .run();
    const status = await (await get(app, ids.creator, '/budget/status')).json();
    expect(status.units).toBe(20.01);
    expect(status.units).toBeGreaterThan(refused.remainingUnits);
    expect(usdKeys({ refused, detail, list, status })).toEqual([]);
  });
});
