import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { dismissToast, notifyState, pushToast } from './slice';
import { Toasts } from './Toasts';

afterEach(() => {
  for (const toast of notifyState().toasts) dismissToast(toast.id);
  cleanup();
});

// Core #2423: a toast is the library's GlassToast, so the glass look reaches it.
it('shows each toast as a GlassToast', () => {
  const { container } = render(<Toasts />);
  act(() => pushToast('Could not share invite'));
  const toast = screen.getByText('Could not share invite');
  expect(toast).toHaveClass('ogm-glass-toast', 'ogm-glass-pane', 'ogm-strong');
  expect(container.querySelector('p')).toBeNull();
  // One live region per toast, not a status region nested inside another.
  expect(screen.getAllByRole('status')).toEqual([toast]);
});
