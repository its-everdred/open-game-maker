import type { MouseEventHandler, ReactNode, Ref } from 'react';
import { GlassButton, GlassMenuItem, GlassReviewRow, GlassStatus } from '../../components/glass';
import { Icon } from '../../components/Icon';

export type ReviewPreview = {
  title: string;
  subtitle: string;
  media: ReactNode;
  onClick: MouseEventHandler<HTMLButtonElement>;
};

export function NeedsYouEntry({
  entryRef,
  count,
  inline,
  preview,
  onOpen,
}: {
  entryRef: Ref<HTMLButtonElement>;
  count: number;
  inline: boolean;
  preview?: ReviewPreview;
  onOpen(): void;
}) {
  const label = `Tasks, ${count} open`;
  if (inline) {
    return (
      <>
        <h3 className="game-menu-sh">
          <GlassButton
            ref={entryRef}
            tone="ghost"
            className="ogm-edit-menu-section-action"
            data-needs-you
            aria-label={label}
            onClick={onOpen}
          >
            Needs you <span className="game-menu-cnt">{count}</span>
          </GlassButton>
        </h3>
        {preview ? <GlassReviewRow {...preview} /> : null}
      </>
    );
  }
  return (
    <GlassMenuItem ref={entryRef} className="studio-reviews-entry" aria-label={label} onClick={onOpen}>
      <span className="studio-reviews-entry-icon">
        <Icon name="reviews" />
      </span>
      <strong>Tasks</strong>
      <GlassStatus tone="you">{count}</GlassStatus>
      <Icon name="caretRight" />
    </GlassMenuItem>
  );
}
