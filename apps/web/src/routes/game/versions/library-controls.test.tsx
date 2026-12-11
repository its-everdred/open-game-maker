import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { VersionBranch } from './rules';
import { VersionControls } from './VersionControls';
import { VersioningDialog } from './VersioningDialog';
import { VersionRow } from './VersionRow';

/* Core #2423: versions, releases and merge build their controls, cards and dialogs from the UI library. */
afterEach(cleanup);

const blue: VersionBranch = {
  id: 'blue',
  gameId: 'game',
  name: 'blue',
  gitRef: 'refs/heads/blue',
  forkPoint: { parentBranchId: 'main', parentRev: 2, gitSha: null },
  headRev: 4,
  latestBuildId: 'blue-build',
  status: 'active',
  createdBy: 'user',
  createdAt: '2026-11-01T00:00:00.000Z',
  version: '0.2.0',
};

it('builds a version row from a glass pane, tags and buttons', () => {
  render(
    <VersionRow branch={blue} current mainBranchId="main" onOpen={vi.fn()} onArchive={vi.fn()} onMerge={vi.fn()} />,
  );
  expect(screen.getByRole('article', { name: 'blue version' })).toHaveClass('ogm-glass-pane');
  expect(screen.getByText('Current')).toHaveClass('ogm-glass-tag');
  expect(screen.getByRole('button', { name: 'Play blue' })).toHaveClass('ogm-glass-button', 'ogm-tone-go');
  expect(screen.getByRole('button', { name: 'Archive blue' })).toHaveClass('ogm-glass-button', 'ogm-tone-glass');
});

it('shows versions and releases as icon orbs', () => {
  render(
    <MemoryRouter>
      <VersionControls gameId="game" branchId="main" mode="play" canEdit />
    </MemoryRouter>,
  );
  for (const name of ['Versions', 'Releases']) {
    const orb = screen.getByRole('button', { name });
    expect(orb).toHaveClass('ogm-glass-orb');
    expect(orb.querySelector('svg')).not.toBeNull();
    expect(orb).not.toHaveTextContent(/\S/);
  }
});

it('opens publish, rollback, archive and merge questions as a glass dialog that ignores close while busy', () => {
  const close = vi.fn();
  const { rerender } = render(
    <VersioningDialog title="Archive blue?" busy onClose={close}>
      <p>The version stays in history.</p>
    </VersioningDialog>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Archive blue?' });
  expect(dialog).toHaveClass('ogm-glass-sheet');
  // The studio menu treats this marker as inside it (the rollback confirmation opens from the menu).
  expect(dialog.parentElement).toHaveClass('ogm-glass-scrim', 'versioning-dialog-backdrop');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  rerender(
    <VersioningDialog title="Archive blue?" onClose={close}>
      <p>The version stays in history.</p>
    </VersioningDialog>,
  );
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Archive blue?' }), { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});
