import type { ReactNode } from 'react';
import { Dialog } from '../Dialog';
import './glass.css';

/**
 * Modal sheet reuses the app's focus trap and focus restoration. `backdropClassName` adds a hook class to the scrim
 * (layout, or an outside-click boundary such as the studio menu's) without changing its look.
 */
export function GlassDialog({
  title,
  onClose,
  backdropClassName,
  children,
}: {
  title: ReactNode;
  onClose(): void;
  backdropClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      className="ogm-glass-pane ogm-strong ogm-glass-sheet ogm-dialog"
      backdropClassName={backdropClassName ? `ogm-glass-scrim ${backdropClassName}` : 'ogm-glass-scrim'}
    >
      {children}
    </Dialog>
  );
}
