import { useState } from 'react';
import { Link } from 'react-router';

import { GlassMenuItem, GlassRow } from '../../../components/glass';
import { Icon } from '../../../components/Icon';
import { openConversation } from '../../build-chat/conversation';
import { isTerminal, useMyJobs } from '../../build-chat/jobs';
import { TicketDetail } from '../../worker-builds/TicketDetail';
import { usePastTickets } from '../../worker-builds/usePastTickets';
import type { WorkState } from '../model';
import { Fold } from './Fold';
import { useActivity } from './useActivity';

const STATE_LABEL: Record<WorkState, string> = { wait: 'Needs you', work: 'Working', done: 'Done' };

/** Reviews, what is being worked on, what is next and what has closed. */
export function ActivityTool({ gameId, onNavigate }: { gameId: string; onNavigate?(): void }) {
  const { rows, queued, loading, error, creatorId } = useActivity(gameId);
  const { jobs } = useMyJobs();
  const past = usePastTickets([{ id: gameId }], creatorId);
  const [detail, setDetail] = useState<{ ticket: string; title: string }>();
  const [open, setOpen] = useState<string>();
  const toggle = (id: string) => () => setOpen((current) => (current === id ? undefined : id));
  const reviews = rows.filter((row) => row.state === 'wait').length;
  // Waiting on the creator outranks being queued.
  const isNext = (row: (typeof rows)[number]) => row.state !== 'wait' && queued.has(row.key);
  const current = rows.filter((row) => row.state !== 'done' && !isNext(row));
  const next = rows.filter(isNext);
  // Completed counts the tickets and builds that have closed, finished or not.
  const closed = [
    ...past.tickets.map((ticket) => ({
      key: ticket.ticket,
      title: ticket.title,
      outcome: ticket.outcome === 'Completed' ? 'Done' : 'Cancelled',
    })),
    ...jobs
      .filter((job) => job.gameId === gameId && isTerminal(job.state))
      .filter((job) => !past.tickets.some((ticket) => ticket.ticket === String(job.aiurIssueNumber)))
      .map((job) => ({
        key: job.id,
        title: job.plan.title,
        outcome: job.state === 'done' ? 'Done' : job.state === 'cancelled' ? 'Cancelled' : 'Failed',
      })),
  ];
  const count = (outcome: string) => closed.filter((item) => item.outcome === outcome).length;
  const row = (item: (typeof rows)[number]) => (
    <GlassMenuItem
      key={item.key}
      className="mf-row"
      onClick={() => {
        if (item.jobId) openConversation(item.jobId);
        else if (item.ticket) setDetail({ ticket: item.ticket, title: item.title });
      }}
    >
      <span className="mf-grow">{item.title}</span>
      <span className={`mf-pill is-${item.state}`}>{isNext(item) ? 'Next' : STATE_LABEL[item.state]}</span>
    </GlassMenuItem>
  );
  return (
    <>
      {loading ? <p className="mf-note">Loading…</p> : null}
      {error || past.error ? <p role="alert">Activity unavailable</p> : null}
      {reviews > 0 ? (
        <div className="mf-rows">
          <Link
            className="ogm-glass-row ogm-glass-menu-item mf-row"
            to={`/${encodeURIComponent(gameId)}/review`}
            onClick={onNavigate}
          >
            <Icon name="reviews" />
            <span className="mf-grow">Reviews</span>
            <span className="mf-pill is-wait">{reviews}</span>
          </Link>
        </div>
      ) : null}
      {current.length ? <div className="mf-rows">{current.map(row)}</div> : null}
      <div className="mf-rows">
        {next.length ? (
          <Fold
            open={open === 'next'}
            onToggle={toggle('next')}
            icon="layers"
            tint="var(--blue-b)"
            title="Build order"
            sub={`${next.length} next`}
          >
            {next.map(row)}
          </Fold>
        ) : null}
        {closed.length ? (
          <Fold
            open={open === 'done'}
            onToggle={toggle('done')}
            icon="check"
            tint="var(--green-b)"
            title="Completed"
            sub={['Done', 'Cancelled', 'Failed']
              .filter((outcome) => outcome === 'Done' || count(outcome))
              .map((outcome) => `${count(outcome)} ${outcome.toLowerCase()}`)
              .join(' · ')}
          >
            {closed.map((item) => (
              <GlassRow key={item.key} className="mf-row">
                <span className="mf-grow">{item.title}</span>
                <span className={`mf-pill${item.outcome === 'Done' ? ' is-done' : ''}`}>{item.outcome}</span>
              </GlassRow>
            ))}
          </Fold>
        ) : null}
        <Link
          className="ogm-glass-row ogm-glass-menu-item mf-row"
          to={`/all/activity?game=${encodeURIComponent(gameId)}`}
          onClick={onNavigate}
        >
          <span className="mf-grow">All activity</span>
          <Icon name="caretRight" />
        </Link>
      </div>
      {detail ? (
        <TicketDetail
          gameId={gameId}
          ticket={detail.ticket}
          title={detail.title}
          creatorId={creatorId}
          onClose={() => setDetail(undefined)}
        />
      ) : null}
    </>
  );
}
