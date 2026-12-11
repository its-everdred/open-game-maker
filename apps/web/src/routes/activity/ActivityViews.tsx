import { Link } from 'react-router';
import { GlassButton, GlassMenuItem, GlassPane, GlassProgress, GlassStatus } from '../../components/glass';
import type { Bucket } from './useActivityGames';

export type ActivityEntry = {
  key: string;
  gameId: string;
  gameTitle?: string;
  title: string;
  bucket: Bucket | 'closed';
  status: string;
  percent?: number | null;
  startedAt?: number;
  endedAt?: number;
  canPlay?: boolean;
  open(): void;
};

export function activityTime(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function statusTone(entry: ActivityEntry) {
  if (entry.status === 'Stopped') return 'fail';
  if (entry.bucket === 'closed') return entry.status === 'Done' ? 'done' : 'wait';
  return entry.bucket === 'next' ? 'wait' : entry.bucket;
}

function ActivityPlay({ entry }: { entry: ActivityEntry }) {
  if (!entry.canPlay) return null;
  return (
    <Link
      className="ogm-glass-button ogm-tone-go ogm-size-sm"
      to={`/g/${encodeURIComponent(entry.gameId)}`}
      aria-label={`Play ${entry.title}${entry.gameTitle ? ` in ${entry.gameTitle}` : ''}`}
    >
      Play
    </Link>
  );
}

function ActivityTicketContent({ entry }: { entry: ActivityEntry }) {
  return (
    <>
      <span className="activity-ticket-title">
        <span>{entry.title}</span>
        {entry.percent != null && <b>{entry.percent}%</b>}
      </span>
      {entry.percent != null && (
        <GlassProgress
          as="span"
          label={`${entry.title} progress`}
          value={entry.percent}
          tone={entry.bucket === 'you' ? 'you' : 'work'}
          aria-hidden="true"
        />
      )}
      <GlassStatus tone={statusTone(entry)}>{entry.bucket === 'you' ? 'Waiting on you' : entry.status}</GlassStatus>
    </>
  );
}

export function ActivityListRow({ entry }: { entry: ActivityEntry }) {
  const row = (
    <GlassMenuItem
      className="activity-row ogm-menu-glossy"
      onClick={entry.open}
      data-bucket={entry.bucket}
      data-progress={entry.percent != null}
    >
      <ActivityTicketContent entry={entry} />
    </GlassMenuItem>
  );
  return entry.canPlay ? (
    <div className="activity-closed-row">
      {row}
      <ActivityPlay entry={entry} />
    </div>
  ) : (
    row
  );
}

const BOARD_COLUMNS = [
  ['you', 'Needs you'],
  ['work', 'Working'],
  ['next', 'Next'],
  ['closed', 'Completed'],
] as const;

export function ActivityBoard({ entries }: { entries: readonly ActivityEntry[] }) {
  return (
    <section className="activity-board" aria-label="Activity board">
      {BOARD_COLUMNS.map(([bucket, label]) => {
        const column = entries.filter((entry) => entry.bucket === bucket);
        return (
          <GlassPane className="activity-board-column" role="region" aria-label={label} key={bucket}>
            <h2>
              {label} <GlassStatus tone="wait">{column.length}</GlassStatus>
            </h2>
            {column.map((entry) => (
              <div className="activity-board-item" key={entry.key}>
                <GlassMenuItem
                  className="activity-board-ticket ogm-menu-glossy"
                  onClick={entry.open}
                  data-bucket={bucket}
                >
                  <ActivityTicketContent entry={entry} />
                  {entry.gameTitle && <small className="activity-entry-game">{entry.gameTitle}</small>}
                </GlassMenuItem>
                <ActivityPlay entry={entry} />
              </div>
            ))}
          </GlassPane>
        );
      })}
    </section>
  );
}

const HOUR = 3_600_000;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric' });
const dateAndTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

export function ActivityTimeline({ entries }: { entries: readonly ActivityEntry[] }) {
  const spans = entries
    .map((entry) => {
      const start = entry.startedAt ?? entry.endedAt;
      const end = start === undefined ? undefined : Math.max(start, entry.endedAt ?? start);
      return { entry, start, end };
    })
    .sort((left, right) => (left.start ?? Infinity) - (right.start ?? Infinity));
  const first = spans[0]?.start;
  const last = spans.reduce((latest, { end }) => Math.max(latest, end ?? latest), first ?? 0);
  const axisStart = Math.floor((first ?? 0) / HOUR) * HOUR;
  const axisEnd = Math.max(axisStart + HOUR, Math.ceil(last / HOUR) * HOUR);
  const duration = axisEnd - axisStart;
  const position = (timestamp: number) => `${((timestamp - axisStart) / duration) * 100}%`;
  const now = Date.now();
  const nowOnAxis = first !== undefined && now >= axisStart && now <= axisEnd;
  const format = duration > 24 * HOUR ? day : clock;
  return (
    <GlassPane className="activity-timeline" role="region" aria-label="Activity timeline">
      {first !== undefined && (
        <div className="activity-timeline-axis" aria-hidden="true">
          {[0, 1, 2, 3].map((tick) => (
            <span key={tick}>{format.format(axisStart + (duration * tick) / 3)}</span>
          ))}
        </div>
      )}
      {nowOnAxis && (
        <div className="activity-timeline-now" aria-hidden="true">
          <span style={{ insetInlineStart: position(now) }} />
        </div>
      )}
      {spans.map(({ entry, start, end }) => (
        <div className="activity-timeline-row" key={entry.key}>
          <GlassButton
            tone="ghost"
            size="sm"
            embedded
            className="activity-timeline-title"
            onClick={entry.open}
            aria-label={[entry.title, entry.gameTitle, entry.status].filter(Boolean).join(', ')}
          >
            <span title={entry.title}>
              {entry.title}
              {entry.gameTitle && (
                <small className="activity-entry-game" title={entry.gameTitle}>
                  {entry.gameTitle}
                </small>
              )}
            </span>
          </GlassButton>
          <div className="activity-timeline-track" data-status={statusTone(entry)}>
            {start !== undefined && end !== undefined && (
              <time
                className="activity-timeline-bar"
                dateTime={new Date(end).toISOString()}
                title={start === end ? dateAndTime.format(end) : dateAndTime.formatRange(start, end)}
                data-instant={start === end}
                style={{
                  insetInlineStart:
                    start === end ? `clamp(0px, ${position(start)} - 2px, 100% - 4px)` : position(start),
                  inlineSize: `${((end - start) / duration) * 100}%`,
                }}
              >
                <span>{start === end ? dateAndTime.format(end) : dateAndTime.formatRange(start, end)}</span>
              </time>
            )}
          </div>
          <ActivityPlay entry={entry} />
        </div>
      ))}
    </GlassPane>
  );
}
