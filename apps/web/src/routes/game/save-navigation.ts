import { useCallback, type RefObject } from 'react';

export function useCloseMenuAfterCheckpoint(
  checkpoint: () => Promise<boolean>,
  suppressMenuStart: RefObject<boolean>,
  menuOpen: RefObject<boolean>,
  setMenuOpen: (open: boolean) => void,
) {
  return useCallback(async () => {
    if (!(await checkpoint())) return false;
    suppressMenuStart.current = menuOpen.current;
    setMenuOpen(false);
    return true;
  }, [checkpoint, suppressMenuStart, menuOpen, setMenuOpen]);
}
