import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const fetchStatus = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api/client', () => ({ api: fetchStatus }));
vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: { session: { id: 'session-a' } } }) }));
import { CheckedPlayLink } from './review-play-gate';

it('withholds Play until the exact link has a passing WebKit check', async () => {
  let resolve!: (value: { state: 'pass'; generation: string }) => void;
  fetchStatus.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const url = `${window.location.origin}/live/demo/42?scenario=yard`;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CheckedPlayLink gameId="game" url={url} />
    </QueryClientProvider>,
  );
  expect(screen.getByText('Not checked on iPhone')).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Play' })).toBeNull();
  resolve({ state: 'pass', generation: '00000000-0000-0000-0000-000000000000' });
  const link = await screen.findByRole('link', { name: 'Play' });
  expect(link).toHaveAttribute('href', `${url}&generation=00000000-0000-0000-0000-000000000000`);
  expect(fetchStatus).toHaveBeenCalledWith(`/games/game/review-play-check?url=${encodeURIComponent(url)}`);
});
