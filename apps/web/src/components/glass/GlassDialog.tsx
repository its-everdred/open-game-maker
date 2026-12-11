import type { ReactNode } from 'react';
import { Dialog } from '../Dialog';
import './glass.css';

/** Modal sheet reuses the app's focus trap and focus restoration. */
/** `className` and `backdropClassName` only place the sheet and scrim on a screen (position, size, inset). */
export function GlassDialog({
  title,
  onClose,
  className,
  backdropClassName,
  role,
  children,
}: {
  title: ReactNode;
  onClose(): void;
  className?: string;
  backdropClassName?: string;
  role?: 'dialog' | 'alertdialog';
  children?: ReactNode;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      role={role}
      className={['ogm-glass-pane ogm-strong ogm-glass-sheet ogm-dialog', className].filter(Boolean).join(' ')}
      backdropClassName={['ogm-glass-scrim', backdropClassName].filter(Boolean).join(' ')}
    >
      {children}
    </Dialog>
  );
}
