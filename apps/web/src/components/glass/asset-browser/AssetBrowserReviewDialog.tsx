import { useState } from 'react';

import { CatalogueIcon } from '../CatalogueIcon';
import { GlassButton, GlassOrb } from '../Glass';
import { GlassDialog } from '../GlassDialog';
import { GlassNoteField } from '../GlassForms';
import type { AssetBrowserReview, AssetBrowserVote } from './types';

export function AssetBrowserReviewDialog({ review, onClose }: { review: AssetBrowserReview; onClose(): void }) {
  const [vote, setVote] = useState(review.vote);
  const [note, setNote] = useState(review.note ?? '');
  const [selectionPressed, setSelectionPressed] = useState(review.selection?.pressed);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const toggle = (next: AssetBrowserVote) => setVote((current) => (current === next ? undefined : next));
  const complete = async (apply: () => void | Promise<boolean>, onSuccess = onClose) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if ((await apply()) === false) setFailed(true);
      else onSuccess();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassDialog
      title={review.title}
      className="asset-browser-review-dialog"
      backdropClassName="asset-browser-review-scrim"
      onClose={() => {
        if (!busy) onClose();
      }}
      placement="bottom"
      closeOnBackdrop={!busy}
    >
      <form
        className="asset-browser-review-form"
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault();
          if (review.readOnly) return;
          const nextVote = vote !== review.vote ? (vote ?? null) : undefined;
          const nextNote = note.trim() !== (review.note ?? '') ? note.trim() : undefined;
          if (nextVote !== undefined || nextNote !== undefined) void complete(() => review.onApply(nextVote, nextNote));
          else onClose();
        }}
      >
        <div className="asset-browser-review-actions">
          <GlassOrb
            type="button"
            aria-label="Thumbs up"
            aria-pressed={vote === 'want'}
            tone={vote === 'want' ? 'go' : 'glass'}
            disabled={busy || review.readOnly || !review.canAllow}
            onClick={() => toggle('want')}
          >
            <CatalogueIcon name="like" />
          </GlassOrb>
          <GlassOrb
            type="button"
            aria-label="Thumbs down"
            aria-pressed={vote === 'avoid'}
            tone={vote === 'avoid' ? 'danger' : 'glass'}
            disabled={busy || review.readOnly}
            onClick={() => toggle('avoid')}
          >
            <CatalogueIcon name="dislike" />
          </GlassOrb>
          {review.selection && (
            <GlassButton
              type="button"
              size="sm"
              aria-pressed={selectionPressed}
              disabled={busy}
              onClick={() => {
                void complete(
                  () => review.selection?.onToggle(),
                  () => setSelectionPressed((current) => current !== true),
                );
              }}
            >
              {review.selection.label}
            </GlassButton>
          )}
          {review.onDetails && (
            <GlassButton
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => {
                review.onDetails?.();
                onClose();
              }}
            >
              Details
            </GlassButton>
          )}
        </div>
        <GlassNoteField
          label="Note"
          labelVisible
          value={note}
          maxLength={500}
          readOnly={busy || review.readOnly}
          onChange={(event) => setNote(event.target.value)}
        />
        {failed && <p role="alert">Could not update the review. Try again.</p>}
        <div className="asset-browser-review-actions">
          <GlassButton type="button" onClick={onClose} disabled={busy}>
            {review.readOnly ? 'Close' : 'Cancel'}
          </GlassButton>
          {!review.readOnly && (
            <GlassOrb type="submit" tone="info" aria-label="Done" disabled={busy}>
              <CatalogueIcon name="check" />
            </GlassOrb>
          )}
        </div>
      </form>
    </GlassDialog>
  );
}
