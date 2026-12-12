import { z } from 'zod';

import { IsoTime, MicroUsd } from './api.js';
import { EnergyBasis } from './energy.js';

const Percent = z.number().min(0).max(100).nullable();

export const ResourceMeter = z.strictObject({
  usedPercent: Percent,
  resetsAt: IsoTime.nullable(),
  period: z.string().nullable(),
  basis: EnergyBasis,
});

export const ResourceCodingSource = ResourceMeter.extend({ id: z.string(), label: z.string() });

// Gas rows show the share of the ledger allowance. Minerals rows estimate the split of recorded coding use because
// the job ledger does not identify the provider account whose allowance the meter reports.
export const ResourceShare = z.strictObject({
  mineralsPercent: Percent,
  gasPercent: Percent,
});

export const ResourceTask = ResourceShare.extend({
  id: z.string(),
  ticketIds: z.array(z.string()).optional(),
  title: z.string(),
  detail: z.string().optional(),
  imageUrl: z.string().nullable(),
});

export const ResourceGame = ResourceShare.extend({
  id: z.string(),
  slug: z.string().nullable(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  canReadActivity: z.boolean().optional(),
  active: z.array(ResourceTask),
  previous: z.array(ResourceTask),
});

export const ResourcePlayer = ResourceShare.extend({
  id: z.string(),
  name: z.string(),
  games: z.array(ResourceGame),
});

export const ResourceAsset = z.strictObject({
  kind: z.string(),
  label: z.string(),
  count: z.number().int().nonnegative(),
  gasPercent: Percent,
  items: z.array(
    z.strictObject({ id: z.string(), label: z.string(), detail: z.string().optional(), gasPercent: Percent }),
  ),
});

const ResourceContext = z.strictObject({
  meters: z.strictObject({ minerals: ResourceMeter, gas: ResourceMeter }),
  attribution: z.strictObject({
    minerals: z.strictObject({ basis: EnergyBasis, startsAt: IsoTime, resetsAt: IsoTime }),
    gas: z.strictObject({ basis: EnergyBasis }),
    unassigned: ResourceShare,
  }),
});

export const ResourceContexts = ResourceContext.extend({ games: z.array(ResourceGame) });
export const ResourceAdminContexts = ResourceContext.extend({
  players: z.array(ResourcePlayer),
  assets: z.array(ResourceAsset),
  codingSources: z.array(ResourceCodingSource).optional(),
  gasSpend: z.strictObject({ usedMicroUsd: MicroUsd, limitMicroUsd: MicroUsd }).optional(),
});

export type ResourceMeter = z.infer<typeof ResourceMeter>;
export type ResourceCodingSource = z.infer<typeof ResourceCodingSource>;
export type ResourceShare = z.infer<typeof ResourceShare>;
export type ResourceTask = z.infer<typeof ResourceTask>;
export type ResourceGame = z.infer<typeof ResourceGame>;
export type ResourcePlayer = z.infer<typeof ResourcePlayer>;
export type ResourceAsset = z.infer<typeof ResourceAsset>;
export type ResourceContexts = z.infer<typeof ResourceContexts>;
export type ResourceAdminContexts = z.infer<typeof ResourceAdminContexts>;
