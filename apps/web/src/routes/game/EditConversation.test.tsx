import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { EditConversation } from './EditConversation';

vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'creator' } } }) }));
vi.mock('../../features/build-chat/Chat', () => ({
  Chat: ({
    dictationTarget,
    jobId,
  }: {
    dictationTarget?: { kind: string; game_id: string; creator_id: string };
    jobId?: string;
  }) => (
    <>
      <output>{JSON.stringify(dictationTarget)}</output>
      <span data-testid="chat-id">{jobId}</span>
    </>
  ),
}));

it('authorizes transcription against the game before a build job exists', () => {
  render(<EditConversation gameId="game" branchId="main" title="Game" onAdmitted={() => {}} reading="inline" />);
  expect(JSON.parse(screen.getByRole('status').textContent!)).toEqual({
    kind: 'edit',
    game_id: 'game',
    creator_id: 'creator',
    session_id: expect.any(String),
  });
});

it('keeps an admitted private conversation open', () => {
  render(
    <EditConversation
      gameId="game"
      branchId="main"
      title="Game"
      admittedJobId="c_1"
      onAdmitted={() => {}}
      reading="inline"
    />,
  );
  expect(screen.getByTestId('chat-id')).toHaveTextContent('c_1');
});
