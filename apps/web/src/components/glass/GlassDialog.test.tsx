import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GlassDialog } from './GlassDialog';

it('uses the shared dialog semantics and closes on Escape', () => {
  const close = vi.fn();
  render(
    <GlassDialog title="Settings" onClose={close}>
      <button>Done</button>
    </GlassDialog>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Settings' });
  expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
}, 30_000);

it('keeps focus in a dialog with no interactive children', () => {
  render(
    <GlassDialog title="Empty" onClose={() => undefined}>
      Nothing to change.
    </GlassDialog>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Empty' });
  expect(dialog).toHaveFocus();
  const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
  dialog.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(dialog).toHaveFocus();
}, 30_000);

it('keeps focus inside when controls appear after an initially empty dialog', () => {
  const { rerender } = render(<GlassDialog title="Loading" onClose={() => undefined} />);
  const dialog = screen.getByRole('dialog', { name: 'Loading' });
  expect(dialog).toHaveFocus();
  rerender(
    <GlassDialog title="Loading" onClose={() => undefined}>
      <button>First</button>
      <button>Last</button>
    </GlassDialog>,
  );
  fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
  expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
  dialog.focus();
  fireEvent.keyDown(dialog, { key: 'Tab' });
  expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
}, 30_000);

it('adds a layout class and can be an alert dialog', () => {
  render(
    <GlassDialog
      title="Delete?"
      role="alertdialog"
      className="place-me"
      backdropClassName="scrim-me"
      onClose={() => undefined}
    >
      <button>Cancel</button>
    </GlassDialog>,
  );
  const dialog = screen.getByRole('alertdialog', { name: 'Delete?' });
  expect(dialog).toHaveClass('ogm-glass-sheet', 'ogm-dialog', 'place-me');
  expect(dialog.parentElement).toHaveClass('ogm-glass-scrim', 'scrim-me');
}, 30_000);
