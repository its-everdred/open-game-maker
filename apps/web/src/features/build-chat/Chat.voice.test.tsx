import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Chat } from './Chat';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../lib/api/client', async (original) => ({
  ...(await original<typeof import('../../lib/api/client')>()),
  api,
}));
vi.mock('./AiurComposer', () => ({
  AiurComposer: ({ onVoiceActivity }: { onVoiceActivity?: () => void }) => (
    <button type="button" onClick={onVoiceActivity}>
      Voice activity
    </button>
  ),
}));
vi.mock('./stream', async (original) => ({
  ...(await original<typeof import('./stream')>()),
  subscribePrivateChat: vi.fn(() => () => {}),
}));

it('adopts the conversation when a voice opening finishes admission', async () => {
  const id = 'c_00000000-0000-4000-8000-000000000001';
  let reads = 0;
  api.mockImplementation(async () => ({
    conversations: ++reads === 1 ? [] : [{ id, kind: 'edit', branchId: 'main', phase: 'released' }],
  }));
  const admitted = vi.fn();
  const draft = { gameId: 'g1', branchId: 'main', title: 'Game' };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Chat
        draft={draft}
        onBack={() => {}}
        onAdmitted={admitted}
        useAiurComposer
        conversationVoiceTarget={{ kind: 'edit', game_id: 'g1', creator_id: 'creator', session_id: 'session' }}
      />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(reads).toBe(1));
  fireEvent.click(screen.getByRole('button', { name: 'Voice activity' }));
  await waitFor(() => expect(admitted).toHaveBeenCalledWith(id, draft));
});
