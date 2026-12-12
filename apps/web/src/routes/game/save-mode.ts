import { useCallback, type RefObject } from 'react';
import type { SetURLSearchParams } from 'react-router';
import type { RoomSession, RoomSessionSnapshot } from '../../features/room/session';
import { pushToast } from '../../lib/notify/slice';

/** Do not switch away from play until its final native checkpoint is durable. */
export function useSaveAwareMode(options: {
  mode: 'play' | 'edit';
  canCreate: boolean;
  canEdit: boolean;
  roomPeer: boolean;
  role: RoomSessionSnapshot['role'];
  session: RoomSession | undefined;
  checkpoint: () => Promise<boolean>;
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  setMenuOpen: (open: boolean) => void;
  suppressMenuStart: RefObject<boolean>;
  scopePending: boolean;
  onPlay: () => void;
}): { setMode: (next: 'play' | 'edit') => void; requestMode: (next: 'play' | 'edit') => Promise<boolean> } {
  const {
    mode,
    canCreate,
    canEdit,
    roomPeer,
    role,
    session,
    checkpoint,
    searchParams,
    setSearchParams,
    setMenuOpen,
    suppressMenuStart,
    scopePending,
    onPlay,
  } = options;
  // Only creators may follow a room into edit mode; otherwise the access redirect can loop (open-games #1528).
  const setMode = useCallback(
    (nextMode: 'play' | 'edit') => {
      if (mode === nextMode || (nextMode === 'edit' && !(canCreate && (canEdit || roomPeer)))) return;
      const next = new URLSearchParams(searchParams);
      next.set('mode', nextMode);
      setSearchParams(next, { replace: true });
    },
    [canCreate, canEdit, mode, roomPeer, searchParams, setSearchParams],
  );
  const requestMode = useCallback(
    async (next: 'play' | 'edit') => {
      if (role === 'peer' || (next === 'edit' && !canEdit)) return false;
      if (next === 'edit' && mode === 'play' && !(await checkpoint())) return false;
      if (next === 'play' && scopePending) {
        pushToast('Saves are still loading');
        return false;
      }
      if (role === 'host') session?.send({ t: 'phase', to: next === 'play' ? 'playing' : 'editing' });
      if (next === 'play') onPlay();
      if (next === 'edit' && mode === 'play') {
        suppressMenuStart.current = true;
        setMenuOpen(false);
      }
      setMode(next);
      return true;
    },
    [canEdit, mode, checkpoint, session, role, scopePending, setMode, setMenuOpen, suppressMenuStart, onPlay],
  );
  return { setMode, requestMode };
}
