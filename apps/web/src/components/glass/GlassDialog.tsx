import type { ReactNode } from 'react';
import { Dialog } from '../Dialog';
import './glass.css';

/**
 * Modal sheet reuses the app's focus trap and focus restoration. `className` is for the screen's layout only (size,
 * placement, grid); the look comes from the library classes.
 */
export function GlassDialog({
  title,
  onClose,
  className,
  children,
}: {
  title: ReactNode;
  onClose(): void;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      className={['ogm-glass-pane ogm-strong ogm-glass-sheet ogm-dialog', className].filter(Boolean).join(' ')}
      backdropClassName="ogm-glass-scrim"
    >
      {children}
    </Dialog>
  );
}
