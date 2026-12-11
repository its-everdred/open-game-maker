import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { Toasts } from './Toasts';
import { dismissToast, notifyState, pushToast } from './slice';

afterEach(() => {
  for (const toast of notifyState().toasts) dismissToast(toast.id);
  cleanup();
});

it('shows each toast as a library GlassToast (core #2423)', () => {
  render(<Toasts />);
  act(() => pushToast('Saved'));
  const toast = screen.getByText('Saved');
  expect(toast).toHaveClass('ogm-glass-toast', 'ogm-glass-pane');
  expect(toast.parentElement).toHaveClass('notify-stack');
});
