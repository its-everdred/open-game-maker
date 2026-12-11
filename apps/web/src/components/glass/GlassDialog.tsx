import type { ReactNode } from 'react';
import { Dialog } from '../Dialog';
import './glass.css';

/**
 * Modal sheet reuses the app's focus trap and focus restoration. `className` and `backdropClassName` only add a
 * screen's layout class (where the sheet sits); the look stays the library's. `role` is `alertdialog` for a question
 * that interrupts (a destructive confirm).
 */
export function GlassDialog({
  title,
  onClose,
  children,
  className,
  backdropClassName,
  role,
}: {
  title: ReactNode;
  onClose(): void;
  children?: ReactNode;
  className?: string;
  backdropClassName?: string;
  role?: 'dialog' | 'alertdialog';
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      className={['ogm-glass-pane ogm-strong ogm-glass-sheet ogm-dialog', className].filter(Boolean).join(' ')}
      backdropClassName={['ogm-glass-scrim', backdropClassName].filter(Boolean).join(' ')}
      role={role}
    >
      {children}
    </Dialog>
  );
}
