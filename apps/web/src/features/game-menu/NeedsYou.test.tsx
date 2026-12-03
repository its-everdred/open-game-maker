import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { CreatorCommand } from '@ogm/contracts/browser';
import { NeedsYou } from './NeedsYou';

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
