import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { CreatorCommand } from '@ogm/contracts/browser';
import { NeedsYou } from './NeedsYou';

vi.mock('../../lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/api/client')>()),
  api: vi.fn(async (_path: string, options: { method: string }) =>
    options.method === 'POST' ? { remainingMs: 5000 } : { status: 'restored' },
  ),
}));

vi.mock('../worker-builds/ReviewInbox', () => ({
  ReviewInbox: ({
    initialTarget,
    initialCommand,
    onBusyChange,
    onClose,
  }: {
    initialTarget?: { title: string };
    initialCommand?: { title: string };
    onBusyChange?(busy: boolean): void;
    onClose(): void;
  }) => (
    <div>
      Opened {initialTarget?.title ?? initialCommand?.title}
      <button onClick={() => onBusyChange?.(true)}>Send</button>
      <button onClick={onClose}>Close detail</button>
    </div>
  ),
}));

it('shows the age of a round beside its question', () => {
  const postedAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  render(
    <NeedsYou
      workers={[]}
      reviews={[
        {
          kind: 'round',
          gameId: 'g1',
          round: { id: 'r1', ticket: '42', question: 'Does this work?', postedAt, media: [] },
        },
      ]}
      commands={[]}
      targets={[]}
      decisions={[]}
      directCommands={[]}
      sessions={[]}
      gameTitles={new Map([['g1', 'Blobs']])}
      readOnlyReviewGames={[]}
      error={false}
      incomplete={false}
      onDecision={vi.fn()}
      onQuestions={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  expect(screen.getByRole('button', { name: /^Does this work\?/ })).toHaveTextContent('3h');
});

it('dismisses a round by swiping and restores it on undo', async () => {
  render(
    <NeedsYou
      workers={[]}
      reviews={[{ kind: 'round', gameId: 'g1', round: { id: 'r1', ticket: '42', question: 'Ready?', media: [] } }]}
      commands={[]}
      targets={[]}
      decisions={[]}
      directCommands={[]}
      sessions={[]}
      gameTitles={new Map([['g1', 'Blobs']])}
      readOnlyReviewGames={[]}
      error={false}
      incomplete={false}
      onDecision={vi.fn()}
      onQuestions={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  const card = screen.getByRole('button', { name: /^Ready\?/ });
  const row = card.parentElement!;
  fireEvent.touchStart(row, { touches: [{ clientX: 200, clientY: 100 }] });
  fireEvent.touchMove(row, { touches: [{ clientX: 160, clientY: 100 }] });
  expect(card).toHaveStyle({ transform: 'translateX(-40px)' });
  expect(row).toHaveAttribute('data-swipe');
  fireEvent.touchEnd(row, { changedTouches: [{ clientX: 100, clientY: 100 }] });
  expect(screen.queryByRole('button', { name: /^Ready\?/ })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  expect(await screen.findByRole('button', { name: /^Ready\?/ })).toBeVisible();
});

it('opens grouped reviews from the counted menu entry', () => {
  render(
    <NeedsYou
      workers={[]}
      reviews={[]}
      commands={[]}
      targets={[{ source: 'core', ticket: '42', title: 'Menu prototype' }]}
      decisions={[]}
      directCommands={[]}
      sessions={[{ game_id: 'g1', game_title: 'Blobs', count: 4 }]}
      gameTitles={new Map([['g1', 'Blobs']])}
      readOnlyReviewGames={[]}
      error={false}
      incomplete={false}
      onDecision={vi.fn()}
      onQuestions={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 2 open/ }));
  const list = screen.getByRole('dialog', { name: 'Reviews' });
  expect(list.parentElement).toBe(document.body);
  expect(list).toHaveAttribute('data-studio-menu-boundary');
  expect(list).toHaveAttribute('data-gm-overlay-allowed');
  expect(within(list).getByRole('button', { name: 'Back to menu' })).toHaveFocus();
  fireEvent.keyDown(within(list).getByRole('button', { name: 'Back to menu' }), { key: 'Tab', shiftKey: true });
  expect(within(list).getByRole('button', { name: /Quick voice chat/ })).toHaveFocus();
  expect(within(list).getByRole('region', { name: 'Blobs' })).toHaveTextContent('4 questions');
  fireEvent.click(within(list).getByRole('button', { name: /Menu prototype/ }));
  expect(screen.getByText('Opened Menu prototype')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close detail' }));
  expect(within(list).getByRole('button', { name: /Menu prototype/ })).toHaveFocus();
  fireEvent.click(within(list).getByRole('button', { name: /Menu prototype/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(within(list).getByRole('button', { name: 'Back to menu' })).toBeDisabled();
  expect(within(list).getByRole('button', { name: /Quick voice chat/ })).toBeDisabled();
});

it('returns focus to Back if the selected review disappears', () => {
  const props = {
    workers: [],
    reviews: [],
    commands: [],
    decisions: [],
    directCommands: [],
    sessions: [],
    gameTitles: new Map<string, string>(),
    readOnlyReviewGames: [],
    error: false,
    incomplete: false,
    onDecision: vi.fn(),
    onQuestions: vi.fn(),
  };
  const view = render(<NeedsYou {...props} targets={[{ source: 'core', ticket: '42', title: 'Menu prototype' }]} />);
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  fireEvent.click(screen.getByRole('button', { name: /Menu prototype/ }));
  view.rerender(<NeedsYou {...props} targets={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Close detail' }));
  expect(screen.getByRole('button', { name: 'Back to menu' })).toHaveFocus();
});

it('opens audio-only choices in the review player', () => {
  const command = {
    game_id: 'g1',
    game_title: 'Blobs',
    decision_id: 'd1',
    title: 'Voice choices',
    question: 'Voice choices',
    ticket: null,
    options: [{ id: 'a', label: 'A', audio: { url: '/voice.mp3' } }],
  } as unknown as CreatorCommand;
  const onDecision = vi.fn();
  render(
    <NeedsYou
      workers={[]}
      reviews={[]}
      commands={[command]}
      targets={[]}
      decisions={[]}
      directCommands={[command]}
      sessions={[]}
      gameTitles={new Map([['g1', 'Blobs']])}
      readOnlyReviewGames={[]}
      error={false}
      incomplete={false}
      onDecision={onDecision}
      onQuestions={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  fireEvent.click(screen.getByRole('button', { name: /Voice choices/ }));
  expect(screen.getByText('Opened Voice choices')).toBeVisible();
  expect(onDecision).not.toHaveBeenCalled();
});

it('opens ordinary creator questions in their decision deck', () => {
  const command = {
    game_id: 'g1',
    game_title: 'Blobs',
    decision_id: 'd1',
    title: 'Question',
    question: 'Question',
    ticket: null,
    options: [{ id: 'a', label: 'A' }],
  } as unknown as CreatorCommand;
  const onDecision = vi.fn();
  render(
    <NeedsYou
      workers={[]}
      reviews={[]}
      commands={[command]}
      targets={[]}
      decisions={[]}
      directCommands={[command]}
      sessions={[]}
      gameTitles={new Map([['g1', 'Blobs']])}
      readOnlyReviewGames={[]}
      error={false}
      incomplete={false}
      onDecision={onDecision}
      onQuestions={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  fireEvent.click(screen.getByRole('button', { name: /Question/ }));
  expect(onDecision).toHaveBeenCalledWith(command);
});

it('opens a text question omitted from the direct feed while keeping other games read-only', () => {
  const command = {
    game_id: 'g1',
    game_title: 'Blobs',
    decision_id: 'd1',
    title: 'Queued question',
    question: 'Queued question',
    ticket: null,
    text_only: true,
    options: [{ id: 'a', label: 'A' }],
  } as unknown as CreatorCommand;
  const onDecision = vi.fn();
  const props = {
    workers: [],
    reviews: [],
    commands: [command],
    targets: [],
    decisions: [],
    directCommands: [],
    sessions: [],
    gameTitles: new Map([['g1', 'Blobs']]),
    error: false,
    incomplete: false,
    onDecision,
    onQuestions: vi.fn(),
  };
  const view = render(<NeedsYou {...props} readOnlyReviewGames={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /Reviews, 1 open/ }));
  fireEvent.click(screen.getByRole('button', { name: /Queued question/ }));
  expect(onDecision).toHaveBeenCalledWith(command);
  onDecision.mockClear();
  view.rerender(<NeedsYou {...props} readOnlyReviewGames={['g1']} />);
  fireEvent.click(screen.getByRole('button', { name: /Queued question/ }));
  expect(onDecision).not.toHaveBeenCalled();
});
