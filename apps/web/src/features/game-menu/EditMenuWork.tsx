import { useState } from 'react';

import type { MemberJob } from '@ogm/contracts/browser';

import { GlassActivityRow, GlassButton } from '../../components/glass';
import { jobBucket, workerBucket } from '../../routes/activity/useActivityGames';
import { openConversation } from '../build-chat/conversation';
import type { WorkerBuild } from '../worker-builds/BuildTracker';
import { commandSource, type ReviewCommand } from '../worker-builds/review-command';
import { TicketConversation } from '../worker-builds/TicketConversation';
import { firstQuestion, workRows } from './model';

export function EditMenuWork({
  gameId,
  creatorId,
  workers,
  jobs,
  requests,
  onActivity,
}: {
  gameId: string;
  creatorId?: string;
  workers: readonly WorkerBuild[];
  jobs: readonly MemberJob[];
  requests: readonly ReviewCommand[];
  onActivity(): void;
}) {
  const [ticket, setTicket] = useState<{ gameId: string; ticket: string; title: string }>();
  const questions = new Map<string, string>();
  for (const request of requests) {
    if (request.ticket && commandSource(request) === gameId) {
      questions.set(request.ticket, firstQuestion(request.question, request.title));
    }
  }
  const builds = new Map(workers.map((worker) => [worker.ticket, worker]));
  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  const rows = workRows(gameId, workers, jobs, new Set(questions.keys())).filter((row) => {
    if (row.state === 'wait') return true;
    if (row.state === 'done') return false;
    const build = builds.get(row.key);
    if (build) return workerBucket(build) === 'work';
    const job = row.jobId ? jobsById.get(row.jobId) : undefined;
    return job && jobBucket(job) === 'work';
  });
  return (
    <>
      {rows.length > 0 ? (
        <section className="game-menu-sec" aria-label="Work">
          <h3 className="game-menu-sh">
            Work <span className="game-menu-cnt">{rows.length}</span>
            <GlassButton tone="ghost" className="ogm-edit-menu-section-action" data-all onClick={onActivity}>
              All
            </GlassButton>
          </h3>
          {rows.slice(0, 2).map((row) => {
            const detail =
              (row.state === 'wait' && row.ticket ? questions.get(row.ticket) : undefined) ??
              builds.get(row.key)?.last ??
              (row.jobId ? jobsById.get(row.jobId)?.stageText : undefined);
            return (
              <GlassActivityRow
                key={row.key}
                title={row.title}
                detail={detail}
                progress={row.percent}
                state={row.state === 'wait' ? 'you' : 'work'}
                status={row.state === 'wait' ? 'Waiting on you' : 'Working'}
                onSelect={() => {
                  if (row.jobId) openConversation(row.jobId);
                  else if (row.ticket) setTicket({ gameId, ticket: row.ticket, title: row.title });
                }}
              />
            );
          })}
        </section>
      ) : null}
      {ticket ? (
        <TicketConversation ticket={ticket} creatorId={creatorId} onClose={() => setTicket(undefined)} />
      ) : null}
    </>
  );
}
