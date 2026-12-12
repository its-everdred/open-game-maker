import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { GlassInput, GlassMenuItem, GlassSelect } from '../../components/glass';
import { adminKeys, adminRequest } from '../admin/api';
import { ConfirmDialog } from '../admin/ConfirmDialog';
import type { GameSummary } from './types';
import { rememberDelistedGame, type ModerationScope } from './useModerationDirectory';

type FlagReason = 'spam' | 'harmful' | 'other';
type Action =
  | { kind: 'delist' }
  | { kind: 'flag-abuse'; reason: FlagReason }
  | { kind: 'early-access'; email: string }
  | { kind: 'release-state'; releaseState: 'released' | 'coming_soon' };

const titles: Record<Exclude<Action['kind'], 'release-state'>, string> = {
  delist: 'Delist this game?',
  'flag-abuse': 'Flag this game?',
  'early-access': 'Grant early access?',
};

export function GameModerationActions({ game, scope }: { game: GameSummary; scope: ModerationScope }) {
  const queryClient = useQueryClient();
  const [action, setAction] = useState<Action | null>(null);
  const comingSoon = game.releaseState === 'coming_soon';
  const change = useMutation({
    mutationFn: ({ kind, ...body }: Action) => {
      const gamePath = `/games/${encodeURIComponent(game.id)}`;
      if (kind === 'release-state') return adminRequest<GameSummary>(gamePath, { method: 'PATCH', json: body });
      return adminRequest<GameSummary | undefined>(`/admin${gamePath}/${kind}`, {
        method: 'POST',
        ...(kind === 'delist' ? {} : { json: body }),
      });
    },
    onSuccess: async (updated, { kind }) => {
      if ((kind === 'delist' || kind === 'release-state') && updated?.delistedAt) {
        await rememberDelistedGame(queryClient, scope, { ...game, ...updated });
      }
      setAction(null);
      if (kind === 'delist' || kind === 'release-state') {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['games'] }),
          queryClient.invalidateQueries({ queryKey: ['game', game.id] }),
          queryClient.invalidateQueries({ queryKey: adminKeys.games() }),
          queryClient.invalidateQueries({ queryKey: adminKeys.builds() }),
        ]);
      }
    },
  });
  const open = (next: Action) => {
    change.reset();
    setAction(next);
  };
  const confirm = () => {
    if (!action || change.isPending) return;
    if (action.kind === 'early-access') {
      const email = action.email.trim();
      if (comingSoon && email) change.mutate({ ...action, email });
      return;
    }
    change.mutate(action);
  };

  return (
    <>
      <GlassMenuItem
        className="ogm-surface-card"
        disabled={change.isPending}
        onClick={() => open({ kind: 'release-state', releaseState: comingSoon ? 'released' : 'coming_soon' })}
      >
        {comingSoon ? 'Release' : 'Coming Soon'}
      </GlassMenuItem>
      {!game.delistedAt && (
        <GlassMenuItem
          className="ogm-surface-card"
          disabled={change.isPending}
          onClick={() => open({ kind: 'delist' })}
        >
          Delist
        </GlassMenuItem>
      )}
      <GlassMenuItem
        className="ogm-surface-card"
        disabled={change.isPending}
        onClick={() => open({ kind: 'flag-abuse', reason: 'harmful' })}
      >
        Flag abuse
      </GlassMenuItem>
      {comingSoon && (
        <GlassMenuItem
          className="ogm-surface-card"
          disabled={change.isPending}
          onClick={() => open({ kind: 'early-access', email: '' })}
        >
          Grant access
        </GlassMenuItem>
      )}
      {action && (
        <ConfirmDialog
          title={
            action.kind === 'release-state'
              ? action.releaseState === 'released'
                ? 'Release this game?'
                : 'Mark Coming Soon?'
              : titles[action.kind]
          }
          busy={change.isPending}
          error={change.isError ? 'Change could not be saved. Try again.' : undefined}
          onCancel={() => setAction(null)}
          onConfirm={confirm}
        >
          <p>{game.title}</p>
          {action.kind === 'early-access' && (
            <label>
              Tester email
              <GlassInput
                type="email"
                readOnly={change.isPending}
                value={action.email}
                onChange={(event) => setAction({ ...action, email: event.target.value })}
              />
            </label>
          )}
          {action.kind === 'flag-abuse' && (
            <label>
              Reason
              <GlassSelect
                disabled={change.isPending}
                value={action.reason}
                onChange={(event) => setAction({ ...action, reason: event.target.value as FlagReason })}
              >
                <option value="spam">Spam</option>
                <option value="harmful">Harmful</option>
                <option value="other">Other</option>
              </GlassSelect>
            </label>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
