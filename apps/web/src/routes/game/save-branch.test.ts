import { afterEach, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { rememberMainSaveBranch, saveBranchScope, useSaveBranchScope } from './save-branch';

afterEach(() => localStorage.clear());

it('uses the same durable scope for the main name and its verified ID across offline reloads', () => {
  const branches = [
    { id: 'branch_main', name: 'main' },
    { id: 'branch_side', name: 'side' },
  ];
  rememberMainSaveBranch('game', branches);
  expect(saveBranchScope('game', 'main', undefined)).toBe('main');
  expect(saveBranchScope('game', 'branch_main', undefined)).toBe('main');
  expect(saveBranchScope('game', 'branch_side', undefined)).toBe('branch_side');
  expect(saveBranchScope('another-game', 'branch_main', undefined)).toBeUndefined();
});

it('does not guess an unknown branch ID while the API and stored mapping are unavailable', () => {
  expect(saveBranchScope('game', 'branch_unknown', undefined)).toBeUndefined();
});

it('keeps an unscoped running session stable if branch lookup later recovers', () => {
  const initial: Parameters<typeof useSaveBranchScope>[0] = {
    gameId: 'game',
    userId: 'user',
    branch: 'branch_main',
    canInspect: true,
    branches: undefined,
    isError: true,
  };
  const view = renderHook((options: Parameters<typeof useSaveBranchScope>[0]) => useSaveBranchScope(options), {
    initialProps: initial,
  });
  expect(view.result.current.unavailable).toBe(true);
  act(() => view.result.current.freeze());
  const recovered = { ...initial, branches: [{ id: 'branch_main', name: 'main' }], isError: false };
  view.rerender(recovered);
  expect(view.result.current).toMatchObject({ branch: undefined, unavailable: true });
  act(() => view.result.current.reset());
  view.rerender(recovered);
  expect(view.result.current).toMatchObject({ branch: 'main', unavailable: false });
  view.unmount();
});

it('uses a recovered branch if no fallback session has started yet', () => {
  const initial: Parameters<typeof useSaveBranchScope>[0] = {
    gameId: 'game',
    userId: 'user',
    branch: 'branch_main',
    canInspect: true,
    branches: undefined,
    isError: true,
  };
  const view = renderHook((options: Parameters<typeof useSaveBranchScope>[0]) => useSaveBranchScope(options), {
    initialProps: initial,
  });
  view.rerender({ ...initial, branches: [{ id: 'branch_main', name: 'main' }], isError: false });
  expect(view.result.current).toMatchObject({ branch: 'main', unavailable: false });
  view.unmount();
});
