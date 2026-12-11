import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AnsweredReviewCard } from './AnsweredReviewCard';
import { MissingMediaStatus } from './MissingMedia';
import { ReReviewCheckbox } from './ReReviewCheckbox';
import { ReviewMatrix } from './ReviewMatrix';
import { SwipeVerdict } from './SwipeVerdict';

/* Core #2423: review and worker-build controls come from the UI library (components/glass), not their own CSS. */
afterEach(cleanup);

it('builds the swipe verdict controls and its sheets from the library', () => {
  render(
    <SwipeVerdict disabled={false} onSend={vi.fn()}>
      <div className="review-deck-playable">
        <img src="/art.png" alt="Artwork" />
      </div>
    </SwipeVerdict>,
  );
  for (const name of ['Undo', 'Needs changes', 'Looks good']) {
    expect(screen.getByRole('button', { name })).toHaveClass('ogm-glass-orb');
  }
  fireEvent.click(screen.getByRole('button', { name: 'Needs changes' }));
  const sheet = screen.getByRole('dialog', { name: 'Needs changes' });
  expect(sheet).toHaveClass('ogm-glass-sheet');
  // The studio menu treats this marker as inside it, so a press here does not close the menu under the sheet.
  expect(sheet.parentElement).toHaveClass('ogm-glass-scrim', 'worker-review-sheet-backdrop');
  expect(screen.getByLabelText('Note (optional)')).toHaveClass('ogm-glass-input');
  expect(screen.getByRole('checkbox', { name: 'Re-review' }).closest('label')).toHaveClass('ogm-glass-checkbox');
  expect(screen.getByRole('button', { name: 'Send changes' })).toHaveClass('ogm-glass-button', 'ogm-tone-go');
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('ogm-glass-button');
});

it('builds the review matrix votes and enlarged view from the library', () => {
  const rows = [
    {
      id: 'walk',
      label: 'Walk',
      cells: [{ optionId: 'walk-v1', label: 'Walk 1', media: { url: '/walk-1.png' } }],
    },
  ];
  render(<ReviewMatrix rows={rows} votes={{ 'walk-v1': { verdict: 'like' } }} onVote={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Like Walk 1' })).toHaveClass('ogm-glass-orb', 'ogm-tone-go');
  expect(screen.getByRole('button', { name: 'Dislike Walk 1' })).toHaveClass('ogm-glass-orb', 'ogm-tone-glass');
  fireEvent.click(screen.getByRole('button', { name: 'Add note for Walk 1' }));
  expect(screen.getByRole('dialog', { name: 'Walk 1' })).toHaveClass('ogm-glass-sheet');
  expect(screen.getByRole('textbox', { name: 'Note for Walk 1' })).toHaveClass('ogm-glass-input');
  expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('ogm-glass-button');
});

it('builds the re-review box, answered cards and the media retry from the library', () => {
  const change = vi.fn();
  render(
    <>
      <ReReviewCheckbox checked={false} onChange={change} />
      <AnsweredReviewCard title="Tree" summary="Liked A" onClick={vi.fn()} />
      <AnsweredReviewCard title="Rock" summary="Liked B" />
      <MissingMediaStatus status="error" onRetry={vi.fn()} />
    </>,
  );
  fireEvent.click(screen.getByRole('checkbox', { name: 'Re-review' }));
  expect(change).toHaveBeenCalledWith(true);
  expect(screen.getByRole('button', { name: /Tree/ })).toHaveClass('ogm-glass-menu-item');
  expect(screen.getByText('Rock').parentElement).toHaveClass('ogm-glass-row');
  expect(screen.getByRole('button', { name: 'Retry' })).toHaveClass('ogm-glass-button');
});
