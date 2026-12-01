import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { HomeActivity } from './HomeActivity';
import type { GameSummary, JobView } from './types';

const games: GameSummary[] = [
  { id: 'g1', familyId: 'f', ownerId: 'u', title: 'My game', repo: null, createdAt: '2026-01-01' },
];
const job: JobView = { id: 'j1', gameId: 'g1', kind: 'new_game', state: 'running', progressPercent: 40 };

it('shows active work for a visible game and opens its activity', () => {
  const open = vi.fn();
  render(<HomeActivity games={games} jobs={[job]} onOpen={open} />);
  fireEvent.click(screen.getByRole('button', { name: '1 job working · My game 40%' }));
  expect(open).toHaveBeenCalledWith('g1');
});

it('omits finished work and jobs for games outside the library', () => {
  render(
    <HomeActivity
      games={games}
      jobs={[
        { ...job, state: 'done' },
        { ...job, gameId: 'other' },
      ]}
      onOpen={() => {}}
    />,
  );
  expect(screen.queryByRole('button')).toBeNull();
});
