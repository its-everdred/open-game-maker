import type { ReactNode } from 'react';

import { GlassDialog } from '../../../components/glass';

export function VersioningDialog({
  title,
  busy = false,
  error,
  children,
  onClose,
}: {
  title: string;
  busy?: boolean;
  error?: string;
  children: ReactNode;
  onClose(): void;
}) {
  return (
    <GlassDialog
      title={title}
      scrimClassName="versioning-dialog-backdrop"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="versioning-dialog-body">
        {children}
        {error ? (
          <p className="versioning-dialog-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </GlassDialog>
  );
}
