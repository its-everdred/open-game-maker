import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { GameMenuProvider } from '../../app/GameMenu';
import { ShowcasePlay } from './ShowcasePlay';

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
