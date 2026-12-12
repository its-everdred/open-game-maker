import type { JobState, ResourceGame, ResourceShare, ResourceTask } from '@ogm/contracts';
import { schema, type Db } from '@ogm/db';
import { and, desc, eq, gte, inArray, isNotNull, lte, or, sql } from 'drizzle-orm';

import type { GameRow } from '../games/games.js';
import { isTerminal } from '../jobs/state.js';
import type { FalCall } from './providers.js';
import { sharePercent } from './resource-assets.js';
import type { ResourceTaskDetails } from './resource-images.js';

type Window = { startsAt: string; resetsAt: string };
type Work = {
  id: string;
  creatorId: string;
  gameId: string;
  state: JobState;
  title: string;
  detail?: string;
  issue: number | null;
  shipped: boolean;
  minerals: number | null;
  gas: number | undefined;
};

function codingUsage(db: Db, from: string, through: string) {
  // Settled deltas from Aiur's existing usage reconciler. Reservations, releases and manual adjustments are not usage.
  const dayMs = 86_400_000;
  const dayBound = (time: string, offset: number) => new Date(Date.parse(time) + offset).toISOString().slice(0, 10);
  return db
    .select({
      jobId: schema.budgetLedger.jobId,
      amount: sql<number>`sum(${schema.budgetLedger.amountMicroUsd})`.as('used'),
    })
    .from(schema.budgetLedger)
    .where(
      and(
        eq(schema.budgetLedger.kind, 'usage'),
        // Use the day index with room for any ledger timezone. The instant gives the exact boundary.
        gte(schema.budgetLedger.dayKey, dayBound(from, -dayMs)),
        lte(schema.budgetLedger.dayKey, dayBound(through, dayMs)),
        gte(schema.budgetLedger.at, from),
        lte(schema.budgetLedger.at, through),
      ),
    )
    .groupBy(schema.budgetLedger.jobId)
    .as('resource_usage');
}

function gasUsage(calls: FalCall[] | undefined) {
  const byJob = new Map<string, number>();
  let total = 0;
  for (const call of calls ?? []) {
    total += call.usd;
    if (call.jobId) byJob.set(call.jobId, (byJob.get(call.jobId) ?? 0) + call.usd);
  }
  return { byJob, total: calls ? total : null };
}

export function readResourceWork(db: Db, period: Window, now: Date, calls: FalCall[] | undefined) {
  const through = now.toISOString();
  const minerals = codingUsage(db, period.startsAt, through);
  const { byJob: gas, total: gasTotal } = gasUsage(calls);
  const jobRows = db
    .select({
      id: schema.jobs.id,
      creatorId: schema.jobs.creatorId,
      gameId: schema.jobs.gameId,
      state: schema.jobs.state,
      issue: schema.jobs.aiurIssueNumber,
      terminalAt: schema.jobs.terminalAt,
      title: sql<unknown>`case when json_valid(${schema.jobs.plan}) then json_extract(${schema.jobs.plan}, '$.title') end`,
      detail: schema.jobProjections.stageText,
      minerals: minerals.amount,
    })
    .from(schema.jobs)
    .leftJoin(minerals, eq(minerals.jobId, schema.jobs.id))
    .leftJoin(schema.jobProjections, eq(schema.jobs.id, schema.jobProjections.jobId))
    .where(
      or(
        inArray(schema.jobs.state, ['queued', 'admitted', 'filed', 'running', 'paused_budget']),
        and(
          eq(schema.jobs.state, 'done'),
          gte(schema.jobs.terminalAt, period.startsAt),
          lte(schema.jobs.terminalAt, through),
        ),
        isNotNull(minerals.jobId),
        inArray(schema.jobs.id, [...gas.keys()]),
      ),
    )
    .orderBy(desc(sql`coalesce(${schema.jobs.terminalAt}, ${schema.jobs.createdAt})`), schema.jobs.id)
    .all();
  const jobIds = new Set(jobRows.map(({ id }) => id));
  const mineralsTotal = jobRows.reduce((total, row) => total + (row.minerals ?? 0), 0);
  const unassignedGas =
    calls?.reduce((total, call) => total + (call.jobId && jobIds.has(call.jobId) ? 0 : call.usd), 0) ?? null;
  const work: Work[] = jobRows.map(({ title, detail, terminalAt, ...job }) => {
    const gasUsed = gas.get(job.id);
    const inMineralsWindow = terminalAt !== null && terminalAt >= period.startsAt && terminalAt <= through;
    return {
      ...job,
      title: typeof title === 'string' && title.trim() ? title : 'Build job',
      ...(detail ? { detail } : {}),
      // Keep older shipped jobs that contributed to either resource's current usage.
      shipped: job.state === 'done' && (inMineralsWindow || (job.minerals ?? 0) > 0 || (gasUsed ?? 0) > 0),
      gas: gasUsed,
    };
  });
  const share = (rows: Work[]): ResourceShare => {
    let mineralAmount = 0;
    let gasAmount = 0;
    let measured = false;
    let assigned = false;
    for (const item of rows) {
      if (item.minerals !== null) {
        measured = true;
        mineralAmount += item.minerals;
      }
      if (item.gas !== undefined) {
        assigned = true;
        gasAmount += item.gas;
      }
    }
    return {
      mineralsPercent: measured && mineralsTotal > 0 ? sharePercent(mineralAmount, mineralsTotal) : null,
      gasPercent:
        gasTotal === null || (!assigned && (unassignedGas ?? 0) > 0) ? null : sharePercent(gasAmount, gasTotal),
    };
  };
  return {
    work,
    share,
    gasTotal,
    attribution: {
      minerals: { basis: mineralsTotal > 0 ? ('estimate' as const) : ('unknown' as const), ...period },
      gas: { basis: calls ? ('estimate' as const) : ('unknown' as const) },
      unassigned: {
        mineralsPercent: null,
        gasPercent: unassignedGas === null || gasTotal === null ? null : sharePercent(unassignedGas, gasTotal),
      },
    },
  };
}

export function resourceGames(
  games: GameRow[],
  work: Work[],
  images: Map<string, string>,
  taskDetails: ResourceTaskDetails,
  share: (rows: Work[]) => ResourceShare,
): ResourceGame[] {
  const tasks = (item: Work): ResourceTask => ({
    id: item.id,
    ticketIds: taskDetails.ticketIds.get(item.id) ?? [],
    title: item.title,
    ...(item.detail ? { detail: item.detail } : {}),
    imageUrl: taskDetails.images.get(item.id) ?? null,
    ...share([item]),
  });
  const byGame = new Map<string, Work[]>();
  for (const item of work) {
    const group = byGame.get(item.gameId) ?? [];
    group.push(item);
    byGame.set(item.gameId, group);
  }
  return games.map(({ id, title, slug }) => {
    const group = byGame.get(id) ?? [];
    return {
      id,
      title,
      slug,
      imageUrl: images.get(id) ?? null,
      active: group.filter((item) => !isTerminal(item.state)).map(tasks),
      previous: group.filter((item) => item.shipped).map(tasks),
      ...share(group),
    };
  });
}
