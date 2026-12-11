import { schema, type Db } from '@ogm/db';
import type { JobState } from '@ogm/contracts';
import { and, desc, inArray } from 'drizzle-orm';

import { isTerminal } from '../jobs/state.js';

type ImageWork = { id: string; gameId: string; issue: number | null; state: JobState; shipped: boolean };
type ReviewItem = { kind?: unknown; ref?: unknown; role?: unknown } | null;
const ticketKey = (gameId: string, ticket: string | number) => `${gameId}:${ticket}`;

export type ResourceTaskDetails = {
  images: Map<string, string>;
  ticketIds: Map<string, string[]>;
};

// Existing review blob policy serves these URLs. Query only jobs the viewer may see and reuse the latest result still.
export function resourceTaskDetails(db: Db, appOrigin: string, work: ImageWork[]): ResourceTaskDetails {
  const details: ResourceTaskDetails = { images: new Map(), ticketIds: new Map() };
  const jobs = new Map(work.filter(({ state, shipped }) => shipped || !isTerminal(state)).map((row) => [row.id, row]));
  if (jobs.size === 0) return details;
  const jobByTicket = new Map<string, string>();
  const tickets = new Set<string>();
  function link(job: ImageWork, issue: number) {
    const ticket = String(issue);
    jobByTicket.set(ticketKey(job.gameId, ticket), job.id);
    tickets.add(ticket);
    const forJob = details.ticketIds.get(job.id) ?? [];
    if (!forJob.includes(ticket)) forJob.push(ticket);
    details.ticketIds.set(job.id, forJob);
  }
  for (const job of jobs.values()) if (job.issue !== null) link(job, job.issue);
  const children = db
    .select({ jobId: schema.jobTickets.jobId, issue: schema.jobTickets.issueNumber })
    .from(schema.jobTickets)
    .where(inArray(schema.jobTickets.jobId, [...jobs.keys()]))
    .all();
  for (const child of children) {
    const job = jobs.get(child.jobId);
    if (job) link(job, child.issue);
  }
  if (tickets.size === 0) return details;

  const rounds = db
    .select({
      gameId: schema.reviewRounds.gameId,
      ticket: schema.reviewRounds.ticket,
      media: schema.reviewRounds.media,
      category: schema.reviewRounds.category,
    })
    .from(schema.reviewRounds)
    .where(
      and(
        inArray(schema.reviewRounds.gameId, [...new Set([...jobs.values()].map(({ gameId }) => gameId))]),
        inArray(schema.reviewRounds.ticket, [...tickets]),
      ),
    )
    .orderBy(desc(schema.reviewRounds.postedAt), desc(schema.reviewRounds.id))
    .all();
  for (const round of rounds) {
    const id = jobByTicket.get(ticketKey(round.gameId, round.ticket));
    if (id === undefined || details.images.has(id)) continue;
    const items = JSON.parse(round.media) as ReviewItem[];
    if (round.category === 'gameplay' && !items.some((item) => item?.kind === 'build')) continue;
    const still = items.find(
      (item) =>
        item?.kind === 'still' &&
        item.role !== 'target' &&
        typeof item.ref === 'string' &&
        /^sha256:[0-9a-f]{64}$/u.test(item.ref),
    );
    if (typeof still?.ref === 'string')
      details.images.set(id, new URL(`/blobs/sha256/${still.ref.slice(7)}`, appOrigin).href);
  }
  return details;
}
