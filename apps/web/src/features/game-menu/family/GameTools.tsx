import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import type { Release } from '@ogm/contracts/browser';

import { Icon } from '../../../components/Icon';
import { api } from '../../../lib/api/client';
import { useSession } from '../../../lib/api/session';
import { useReleases } from '../../../routes/game/releases/api';
import { RollbackDialog } from '../../../routes/game/releases/RollbackDialog';
import '../../../routes/game/versions/versioning.css';
import { openConversation } from '../../build-chat/conversation';
import { useMyJobs } from '../../build-chat/jobs';
import { useCreatorCommands } from '../../commands-inbox/commands';
import { commandSource } from '../../worker-builds/review-command';
import { TicketDetail } from '../../worker-builds/TicketDetail';
import { useWorkers } from '../../worker-builds/useWorkers';
import { workRows, type WorkState } from '../model';
import './menu-family.css';

export type ToolName = 'activity' | 'versions' | 'access' | 'settings';

export type ToolGame = {
  id: string;
  ownerId: string;
  version?: string;
  canManageAccess?: boolean;
};

const TOOLS: Record<ToolName, { label: string; icon: string; color: string }> = {
  activity: { label: 'Activity', icon: 'activity', color: 'var(--purple-b)' },
  versions: { label: 'Versions', icon: 'versions', color: 'var(--green-b)' },
  access: { label: 'Access', icon: 'person', color: 'var(--blue-b)' },
  settings: { label: 'Settings', icon: 'settings', color: 'var(--yellow-b)' },
};
const STATE_LABEL: Record<WorkState, string> = { wait: 'Needs you', work: 'Working', done: 'Done' };

type User = {
  email: string;
  name: string | null;
  userId: string | null;
  role: 'player' | 'maker' | 'admin';
  access: 'hide' | 'play' | 'edit';
};
const accessPath = (gameId: string) => `/games/${encodeURIComponent(gameId)}/access`;
const useAccess = (gameId: string, enabled: boolean) =>
  useQuery({
    queryKey: ['game-access', gameId],
    queryFn: () => api<{ users: User[] }>(accessPath(gameId)),
    retry: false,
    enabled,
  });

/** The game's work, one row per ticket; a ticket waiting for review needs the creator. */
function useActivity(gameId: string) {
  const session = useSession().data;
  const creatorId = session?.user.id;
  const { commands } = useCreatorCommands(creatorId, session?.session?.id);
  const waiting = new Set(
    commands
      .filter((command) => commandSource(command) === gameId)
      .flatMap((command) => (command.ticket ? [command.ticket] : [])),
  );
  const { workers, loading, error } = useWorkers([{ id: gameId }], undefined, creatorId);
  const { jobs } = useMyJobs();
  const review = workers.filter((worker) => worker.state === 'human-review');
  const rows = [
    ...review.map((worker) => ({
      key: worker.ticket,
      ticket: worker.ticket.slice(gameId.length + 1),
      title: worker.title,
      state: 'wait' as WorkState,
      jobId: undefined as string | undefined,
    })),
    ...workRows(gameId, workers, jobs, waiting),
  ];
  return { rows, loading, error, creatorId };
}

/** Activity, Versions, Access and (where the caller has them) Settings, as tiles with their current state. */
export function GameToolTiles({
  game,
  tools,
  onOpen,
}: {
  game: ToolGame;
  tools: readonly ToolName[];
  onOpen(tool: ToolName): void;
}) {
  const activity = useActivity(game.id);
  const access = useAccess(game.id, game.canManageAccess === true);
  const working = activity.rows.filter((row) => row.state === 'work').length;
  const people = access.data?.users.length;
  const detail: Partial<Record<ToolName, string>> = {
    activity: working ? `${working} working` : undefined,
    versions: game.version ? `v${game.version}` : undefined,
    access: people === undefined ? undefined : people === 1 ? '1 person' : `${people} people`,
  };
  return (
    <div className="mf-tiles">
      {tools.map((tool) => (
        <button key={tool} type="button" className="mf-tile mf-glass" onClick={() => onOpen(tool)}>
          <span className="mf-tint" style={{ '--k': TOOLS[tool].color } as React.CSSProperties}>
            <Icon name={TOOLS[tool].icon} />
          </span>
          <span>
            {TOOLS[tool].label}
            {detail[tool] ? <small className="mf-sub">{detail[tool]}</small> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

export const toolLabel = (tool: ToolName) => TOOLS[tool].label;

function ActivityTool({ gameId, onNavigate }: { gameId: string; onNavigate?(): void }) {
  const { rows, loading, error, creatorId } = useActivity(gameId);
  const [detail, setDetail] = useState<{ ticket: string; title: string }>();
  return (
    <>
      {loading ? <p className="mf-note">Loading…</p> : null}
      {error ? <p role="alert">Activity unavailable</p> : null}
      <div className="mf-rows">
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            className="mf-row"
            onClick={() => {
              if (row.jobId) openConversation(row.jobId);
              else if (row.ticket) setDetail({ ticket: row.ticket, title: row.title });
            }}
          >
            <span className="mf-grow">{row.title}</span>
            <span className={`mf-pill is-${row.state}`}>{STATE_LABEL[row.state]}</span>
          </button>
        ))}
        <Link className="mf-row" to={`/all/activity?game=${encodeURIComponent(gameId)}`} onClick={onNavigate}>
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

function VersionsTool({ gameId, onNavigate }: { gameId: string; onNavigate?(): void }) {
  const releases = useReleases(gameId);
  const [rollback, setRollback] = useState<Release>();
  const history = [...(releases.data ?? [])].reverse();
  const gamePath = `/g/${encodeURIComponent(gameId)}`;
  return (
    <>
      {releases.isPending ? <p className="mf-note">Loading…</p> : null}
      {releases.isError ? <p role="alert">Versions unavailable</p> : null}
      <div className="mf-rows">
        {history.map((release, index) => (
          <div key={release.id} className="mf-row">
            <span className="mf-grow">
              v{release.version}
              {index === 0 ? <span className="mf-pill is-live">Live</span> : null}
              <small className="mf-sub">{new Date(release.publishedAt).toLocaleDateString()}</small>
            </span>
            <Link
              className="mf-orb is-sm mf-glass"
              aria-label={`Play v${release.version}`}
              to={`${gamePath}?build=${encodeURIComponent(release.buildId)}`}
              onClick={onNavigate}
            >
              <Icon name="play" />
            </Link>
            {index > 0 ? (
              <button
                type="button"
                className="mf-orb is-sm mf-glass"
                aria-label={`Make v${release.version} live`}
                onClick={() => setRollback(release)}
              >
                <Icon name="rollback" />
              </button>
            ) : null}
          </div>
        ))}
        <Link className="mf-row" to={`${gamePath}/releases?action=publish`} onClick={onNavigate}>
          <span className="mf-grow">Publish</span>
          <Icon name="publish" />
        </Link>
        {/* Branches and merges stay on the Versions screen. */}
        <Link className="mf-row" to={`${gamePath}/versions`} onClick={onNavigate}>
          <span className="mf-grow">All versions</span>
          <Icon name="versions" />
        </Link>
      </div>
      {rollback ? (
        <RollbackDialog
          gameId={gameId}
          release={rollback}
          onRolledBack={() => setRollback(undefined)}
          onClose={() => setRollback(undefined)}
        />
      ) : null}
    </>
  );
}

const ACCESS = [
  { value: 'hide', icon: 'eyeOff', label: 'Hide' },
  { value: 'play', icon: 'play', label: 'Play' },
  { value: 'edit', icon: 'edit', label: 'Edit' },
] as const;

function AccessTool({ gameId, ownerId }: { gameId: string; ownerId: string }) {
  const queryClient = useQueryClient();
  const mutationKey = ['game-access-update', gameId] as const;
  const pending = useIsMutating({ mutationKey }) > 0;
  const users = useAccess(gameId, true);
  const update = useMutation({
    mutationKey,
    mutationFn: ({ email, access }: Pick<User, 'email' | 'access'>) =>
      api(`${accessPath(gameId)}/${encodeURIComponent(email)}`, { method: 'PUT', json: { access } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['game-access', gameId] }),
  });
  const people = [...(users.data?.users ?? [])].sort(
    (a, b) => Number(b.userId === ownerId) - Number(a.userId === ownerId),
  );
  return (
    <>
      {users.isPending ? <p className="mf-note">Loading…</p> : null}
      {users.isError ? <p role="alert">Couldn’t load access.</p> : null}
      <div className="mf-rows">
        {people.map((user) => {
          const name = user.name || user.email;
          return (
            <div key={user.email} className="mf-row">
              <span className="mf-who" aria-hidden="true">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="mf-grow">
                {name}
                {user.userId === ownerId ? <small className="mf-sub">Owner</small> : null}
              </span>
              {user.userId === ownerId ? null : (
                <span className="mf-seg" role="group" aria-label={`${name} access`}>
                  {ACCESS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-label={option.label}
                      aria-pressed={user.access === option.value}
                      disabled={pending || (option.value === 'edit' && user.role === 'player')}
                      onClick={() => update.mutate({ email: user.email, access: option.value })}
                    >
                      <Icon name={option.icon} />
                    </button>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {update.isError ? <p role="alert">Couldn’t change access.</p> : null}
    </>
  );
}

/** One tool's contents, used in place by the game select cog and the edit menu. */
export function GameTool({
  tool,
  game,
  settings,
  onNavigate,
}: {
  tool: ToolName;
  game: ToolGame;
  /** The Settings tool's rows, which the edit menu owns. */
  settings?: ReactNode;
  onNavigate?(): void;
}) {
  if (tool === 'activity') return <ActivityTool gameId={game.id} onNavigate={onNavigate} />;
  if (tool === 'versions') return <VersionsTool gameId={game.id} onNavigate={onNavigate} />;
  if (tool === 'access') return <AccessTool gameId={game.id} ownerId={game.ownerId} />;
  return <>{settings}</>;
}

/** The cog's expansion under a selected game: tiles, then the opened tool with Back, all in place. */
export function CogTools({ game, onEscape }: { game: ToolGame; onEscape(): void }) {
  const [tool, setTool] = useState<ToolName>();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector('button')?.focus({ preventScroll: true });
    root.current?.scrollIntoView?.({ block: 'nearest' });
  }, [tool]);
  const tools: ToolName[] = game.canManageAccess ? ['activity', 'versions', 'access'] : ['activity', 'versions'];
  return (
    <div
      ref={root}
      className="mf mf-tool"
      onKeyDown={(event) => {
        // A dialog portalled out of the tool handles its own keys.
        if (event.key !== 'Escape' || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        if (tool) setTool(undefined);
        else onEscape();
      }}
    >
      {tool ? (
        <>
          <div className="mf-tool-head">
            <button
              type="button"
              className="mf-orb is-sm mf-glass"
              aria-label="Back"
              onClick={() => setTool(undefined)}
            >
              <Icon name="caretLeft" />
            </button>
            <h3>{toolLabel(tool)}</h3>
          </div>
          <GameTool tool={tool} game={game} />
        </>
      ) : (
        <GameToolTiles game={game} tools={tools} onOpen={setTool} />
      )}
    </div>
  );
}
