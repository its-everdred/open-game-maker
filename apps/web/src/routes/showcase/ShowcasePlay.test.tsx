import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { GameMenuProvider } from '../../app/GameMenu';
import { ShowcasePlay } from './ShowcasePlay';

// The showcase records currently match no published game; one stand-in lets the edit bar render.
vi.mock('../games/showcase', () => ({
  mergeShowcase: () => [{ id: 'g', title: 'Skyward', showcase: { id: 'skyward-squadron' } }],
}));

afterEach(cleanup);

it('does not open a removed showcase placeholder', async () => {
  render(
    <MemoryRouter initialEntries={['/g/showcase/mossy-leap?mode=play']}>
      <GameMenuProvider>
        <Routes>
          <Route path="/g/showcase/:id" element={<ShowcasePlay />} />
          <Route path="/all" element={<p>Games library</p>} />
        </Routes>
      </GameMenuProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByText('Games library')).toBeVisible();
  expect(screen.queryByTitle('Mossy Leap')).toBeNull();
});

it('draws the edit bar Play control as a glass orb (core 2423)', async () => {
  render(
    <MemoryRouter initialEntries={['/g/showcase/skyward-squadron?mode=edit']}>
      <GameMenuProvider>
        <Routes>
          <Route path="/g/showcase/:id" element={<ShowcasePlay />} />
        </Routes>
      </GameMenuProvider>
    </MemoryRouter>,
  );
  const play = await screen.findByRole('button', { name: 'Play' });
  expect(play).toHaveClass('ogm-glass-orb', 'ogm-tone-go');
  expect(play.querySelector('.icon svg')).not.toBeNull();
});
