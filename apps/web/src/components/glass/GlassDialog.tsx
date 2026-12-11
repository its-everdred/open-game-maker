import type { ReactNode } from 'react';
import { Dialog } from '../Dialog';
import './glass.css';

/**
 * Modal sheet reuses the app's focus trap and focus restoration. `scrimClassName` adds a marker class to the scrim (no
 * look of its own), e.g. one the studio menu treats as inside it so pressing the sheet does not close the menu.
 */
export function GlassDialog({
  title,
  onClose,
  scrimClassName,
  children,
}: {
  title: ReactNode;
  onClose(): void;
  scrimClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      className="ogm-glass-pane ogm-strong ogm-glass-sheet ogm-dialog"
      backdropClassName={scrimClassName ? `ogm-glass-scrim ${scrimClassName}` : 'ogm-glass-scrim'}
    >
      {children}
    </Dialog>
  );
}
