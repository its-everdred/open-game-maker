import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../../lib/api/client';
import { BuildOrder } from './BuildOrder';

vi.mock('./TicketConversation', () => ({
  TicketConversation: ({ ticket }: { ticket: { title: string } }) => <div>Chat: {ticket.title}</div>,
}));
vi.mock('../../lib/api/client', () => ({
  api: vi.fn((path: string) =>
    Promise.resolve(
      path.endsWith('/build-order')
        ? { features: ['roads'] }
        : {
            contract: 'aiur.build_order',
            contract_version: 1,
            build_order_id: 'roads',
            title: 'Roads',
            generated_at: '2026-12-01T00:00:00Z',
            sources: { pack: { status: 'unknown' }, tracker: { status: 'known' }, progress: { status: 'unknown' } },
            progress: { status: 'unknown' },
            epics: [],
            features: [],
            lanes: [],
            edges: [],
            gates: [],
            waves: [],
            critical_path: { status: 'unknown' },
            tickets: [{ id: '10', number: 10, title: 'Road ticket', url: 'https://example.com/10' }],
          },
    ),
  ),
}));

it('loads a game feature and lets the creator return to activity', async () => {
  const back = vi.fn();
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <BuildOrder gameId="game" creatorId="owner" onBack={back} />
    </QueryClientProvider>,
  );
  const link = await screen.findByRole('link', { name: /Road ticket/ }, { timeout: 30_000 });
  expect(link.getAttribute('href')).toBe('#ticket-10');
  fireEvent.click(link);
  expect(screen.getByText('Chat: Road ticket')).toBeTruthy();
  await act(async () => {
    client
      .getQueryCache()
      .find({ queryKey: ['build-order', 'owner', 'game', 'roads'] })!
      .setState({
        status: 'error',
        error: new Error('Access revoked'),
      });
  });
  await waitFor(() => expect(screen.queryByRole('link', { name: /Road ticket/ })).toBeNull(), { timeout: 30_000 });
  expect(screen.queryByText('Chat: Road ticket')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('Build order unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Back to activity' }));
  expect(back).toHaveBeenCalledOnce();
}, 45_000);

it('drops a selected feature when it is no longer in the refreshed list', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(['build-order-features', 'owner', 'game'], { features: ['roads', 'trees'] });
  render(
    <QueryClientProvider client={client}>
      <BuildOrder gameId="game" creatorId="owner" onBack={() => {}} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByRole('combobox', { name: 'Build order' }), { target: { value: 'trees' } });
  await waitFor(() => expect(api).toHaveBeenLastCalledWith('/games/game/build-order/trees'), { timeout: 30_000 });
  client.removeQueries({ queryKey: ['build-order', 'owner', 'game', 'roads'] });
  await act(async () => {
    client.setQueryData(['build-order-features', 'owner', 'game'], { features: ['roads', 'rivers'] });
  });
  await waitFor(() => expect(api).toHaveBeenLastCalledWith('/games/game/build-order/roads'), { timeout: 30_000 });
}, 45_000);
