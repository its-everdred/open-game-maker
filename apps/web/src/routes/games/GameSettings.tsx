import { useQuery } from '@tanstack/react-query';
import type { CSSProperties } from 'react';

import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { api } from '../../lib/api/client';
import { jobLabel } from './Tile';
import type { GameSummary, JobView } from './types';
import './game-settings.css';

// prototypes/ogm-glass/GamesList.html and AccessEntry.html (#1639): the cog beside Play and Edit.
export function CogGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

const ROWS = [
  { key: 'versions', label: 'Versions', color: 'var(--green-b)', path: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5' },
  { key: 'activity', label: 'Activity', color: 'var(--purple-b)', path: 'M3 12h4l3-7 4 14 3-7h4' },
  {
    key: 'access',
    label: 'Access',
    color: 'var(--blue-b)',
    path: 'M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c1.8.8 3 2.9 3 5.7',
  },
] as const;

/** The game's settings sheet: Versions (Publish lives there), Activity and Access. */
export function GameSettings({
  game,
  job,
  onVersions,
  onActivity,
  onAccess,
  onClose,
}: {
  game: GameSummary;
  job?: JobView;
  onVersions(): void;
  onActivity(): void;
  onAccess(): void;
  onClose(): void;
}) {
  // Same key as the Access screen, so opening Access reuses this answer.
  const access = useQuery({
    queryKey: ['game-access', game.id],
    queryFn: () => api<{ users: unknown[] }>(`/games/${encodeURIComponent(game.id)}/access`),
    retry: false,
    enabled: game.canManageAccess === true,
  });
  const people = access.data?.users.length;
  const detail = {
    versions: game.stats?.version ? `v${game.stats.version} live` : undefined,
    activity: job ? jobLabel(job) : undefined,
    access: people === undefined ? undefined : people === 1 ? '1 person' : `${people} people`,
  };
  const actions = { versions: onVersions, activity: onActivity, access: onAccess };
  return (
    <Dialog title={game.title} className="game-settings" backdropClassName="game-settings-backdrop" onClose={onClose}>
      <button type="button" className="game-settings-close" aria-label="Close" onClick={onClose}>
        <Icon name="close" />
      </button>
      <div className="game-settings-rows">
        {ROWS.filter(({ key }) => key !== 'access' || game.canManageAccess).map(({ key, label, color, path }) => (
          <button
            type="button"
            key={key}
            className="game-settings-row"
            style={{ '--k': color } as CSSProperties}
            onClick={actions[key]}
          >
            <span className="game-settings-icon">
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={path} />
              </svg>
            </span>
            <span className="game-settings-text">
              <span>{label}</span>
              {detail[key] && <small>{detail[key]}</small>}
            </span>
            <svg
              className="game-settings-chevron"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
