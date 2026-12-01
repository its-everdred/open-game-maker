import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { HomeHero } from './HomeHero';
import type { GameSummary } from './types';

const game: GameSummary = {
  id: 'g1',
  familyId: 'f',
  ownerId: 'u',
  title: 'My game',
  repo: null,
  createdAt: '2026-01-01',
  coverUrl: '/cover.webp',
};

it('opens the game sheet while its play and edit actions remain independent', () => {
  const open = vi.fn();
  const play = vi.fn();
  const edit = vi.fn();
  render(<HomeHero game={game} onOpen={open} onPlay={play} onEdit={edit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open My game' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledTimes(1);
  expect(edit).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('heading', { name: 'My game' })).toBeVisible();
});

it('does not offer actions unavailable to the player', () => {
  render(<HomeHero game={{ ...game, canPlay: false }} onOpen={() => {}} onEdit={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
});

it('shows the game title once when no cover art is available', () => {
  render(<HomeHero game={{ ...game, coverUrl: null }} onOpen={() => {}} />);
  expect(screen.getAllByText('My game')).toHaveLength(1);
});

it('does not open a game whose setup has not completed', () => {
  const open = vi.fn();
  render(<HomeHero game={{ ...game, creationStatus: 'creating' }} onOpen={open} onPlay={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Open My game' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Open My game' }));
  expect(open).not.toHaveBeenCalled();
});
