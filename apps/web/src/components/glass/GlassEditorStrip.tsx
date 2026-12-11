import { useId, type ComponentProps, type ReactNode } from 'react';

import { FocusZone, useFocusable } from '../../lib/input';
import { CatalogueIcon } from './CatalogueIcon';
import { GlassButton, GlassPane } from './Glass';
import './glass-editor-strip.css';

export type GlassEditorStripItem = {
  id: string;
  label: string;
  thumbnail?: string;
  fallback?: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

export function GlassEditorStrip({
  items,
  onSearch,
  searchExpanded,
  className,
}: {
  items: readonly GlassEditorStripItem[];
  onSearch: () => void;
  searchExpanded?: boolean;
  className?: string;
}) {
  const focusZoneId = useId();
  return (
    <FocusZone id={focusZoneId}>
      <GlassPane className={className ? `ogm-editor-strip ${className}` : 'ogm-editor-strip'}>
        {items.length > 0 && (
          <div
            className="ogm-editor-strip-thumbnails"
            role="group"
            aria-label="Scenes and assets"
            onWheel={(event) => {
              if (event.deltaX || event.shiftKey || event.ctrlKey) return;
              const scroller = event.currentTarget;
              const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientWidth : 1;
              scroller.scrollLeft += event.deltaY * unit;
            }}
          >
            {items.map(({ id, label, thumbnail, fallback, pressed, disabled, onSelect }) => (
              <StripButton
                key={id}
                className="ogm-editor-strip-tile"
                aria-label={label}
                title={label}
                aria-pressed={pressed}
                disabled={disabled}
                onClick={onSelect}
              >
                {thumbnail && (
                  <img
                    key={thumbnail}
                    src={thumbnail}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    onError={(event) => (event.currentTarget.hidden = true)}
                  />
                )}
                {fallback && <span className="ogm-editor-strip-fallback">{fallback}</span>}
              </StripButton>
            ))}
          </div>
        )}
        <StripButton
          className="ogm-editor-strip-tile ogm-editor-strip-search"
          aria-label="Search assets"
          aria-haspopup="dialog"
          aria-expanded={searchExpanded}
          onClick={onSearch}
        >
          <CatalogueIcon name="search" size={24} />
        </StripButton>
      </GlassPane>
    </FocusZone>
  );
}

function StripButton(props: ComponentProps<typeof GlassButton>) {
  const { ref, focusSelf } = useFocusable({ focusable: !props.disabled });
  return (
    <GlassButton
      {...props}
      embedded
      ref={ref}
      onFocus={() => focusSelf()}
      onKeyDown={(event) => {
        // Leave Enter to the focused button and the gamepad poller's synthetic click.
        if (event.key === 'Enter') event.stopPropagation();
      }}
    />
  );
}
