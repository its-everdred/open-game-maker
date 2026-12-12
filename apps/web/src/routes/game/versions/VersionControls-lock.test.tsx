import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { expect, it } from 'vitest';
import { VersionControls } from './VersionControls';

it('does not navigate away while a save checkpoint is locked', () => {
  function Location() {
    return <output>{useLocation().pathname}</output>;
  }
  render(
    <MemoryRouter initialEntries={['/g/game']}>
      <Location />
      <VersionControls gameId="game" branchId="main" mode="play" canEdit onNavigate={() => false} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Versions' }));
  fireEvent.click(screen.getByRole('button', { name: 'Releases' }));
  expect(screen.getByText('/g/game')).toBeTruthy();
});
