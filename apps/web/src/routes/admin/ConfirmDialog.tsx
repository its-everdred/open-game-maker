import type { ReactNode } from 'react';

import { GlassButton, GlassDialog } from '../../components/glass';

export function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Confirm',
  busy = false,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  error?: string;
  onConfirm(): void | Promise<void>;
  onCancel(): void;
}) {
  return (
    <GlassDialog
      title={title}
      role="alertdialog"
      className="admin-dialog"
      onClose={() => (busy ? undefined : onCancel())}
    >
      <div>{children}</div>
      {error ? (
        <p className="admin-dialog-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="admin-dialog-actions">
        <GlassButton size="sm" disabled={busy} onClick={onCancel}>
          Cancel
        </GlassButton>
        <GlassButton tone="danger" size="lg" disabled={busy} onClick={onConfirm}>
          {busy ? 'Saving…' : confirmLabel}
        </GlassButton>
      </div>
    </GlassDialog>
  );
}
