import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BuildOrder } from './BuildOrder';

vi.mock('../../../vendor/aiur-build-order/src/index.js', () => ({
  STYLES: '',
  renderReview: () => '<a href="#ticket-10">Road ticket</a>',
  renderGraph: () => '<svg></svg>',
}));
vi.mock('./TicketConversation', () => ({
  TicketConversation: ({ ticket }: { ticket: { title: string } }) => <div>Chat: {ticket.title}</div>,
}));
vi.mock('../../lib/api/client', () => ({
  api: (path: string) =>
    Promise.resolve(
      path.endsWith('/build-order') ? { features: ['roads'] } : { tickets: [{ number: 10, title: 'Road ticket' }] },
    ),
}));

it('loads a game feature and lets the creator return to activity', async () => {
  const back = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BuildOrder gameId="game" creatorId="owner" onBack={back} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText('Road ticket')).toBeTruthy();
  fireEvent.click(screen.getByText('Road ticket'));
  expect(screen.getByText('Chat: Road ticket')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back to activity' }));
  expect(back).toHaveBeenCalledOnce();
});
