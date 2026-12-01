import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { HomeLandscape } from './HomeLandscape';
import type { GameSummary } from './types';

const game: GameSummary = {
  id: 'g1',
  familyId: 'f',
  ownerId: 'u',
  title: 'My game',
  repo: null,
  createdAt: '2026-01-01',
  choices: { genre: ['Puzzle'], vibe: ['Cozy'] },
};

it('presents the featured game and independently opens play or edit', () => {
  const play = vi.fn();
  const edit = vi.fn();
  render(<HomeLandscape game={game} onPlay={play} onEdit={edit} />);
  expect(screen.getByRole('heading', { name: 'My game' })).toBeVisible();
  expect(screen.getByText('Puzzle')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(play).toHaveBeenCalledOnce();
  expect(edit).toHaveBeenCalledOnce();
});

it('does not offer actions for an unavailable game', () => {
  render(<HomeLandscape game={{ ...game, canPlay: false }} onPlay={() => {}} onEdit={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
});

it('shows icon tags on the desktop featured game', () => {
  const { container } = render(<HomeLandscape game={game} desktop onPlay={() => {}} />);
  expect(screen.getByRole('heading', { name: 'My game' })).toBeVisible();
  expect(screen.getByText('Puzzle')).toBeVisible();
  expect(screen.getByText('Cozy')).toBeVisible();
  expect(container.querySelectorAll('.games-desktop-tags .icon')).toHaveLength(2);
});
