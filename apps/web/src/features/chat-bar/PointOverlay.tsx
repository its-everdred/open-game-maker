import { useEffect, useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import { GlassOrb, GlassPane } from '../../components/glass';
import { openThreadPointing } from '../executor-thread/thread';
import { describePoint, pointLabel, pointTarget } from './point';

export function PointOverlay({ onClose }: { onClose(): void }) {
  const overlay = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<{ element: Element; component: string }>();
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onClose]);
  const select = (x: number, y: number) => {
    const target = document.elementsFromPoint(x, y).find((element) => !overlay.current?.contains(element));
    if (target && target !== document.body && target !== document.documentElement) setSelected(pointTarget(target));
  };
  const rect = selected?.element.getBoundingClientRect();
  const label = selected && pointLabel(selected.element);
  return (
    <div
      ref={overlay}
      className="executor-point-overlay"
      data-gm-overlay-allowed
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          select(event.clientX, event.clientY);
          setLocked(true);
        }
      }}
      onPointerMove={(event) => {
        if (!locked && event.pointerType === 'mouse' && event.target === event.currentTarget)
          select(event.clientX, event.clientY);
      }}
    >
      {rect && selected ? (
        <div
          className="executor-point-outline"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
        >
          <span>
            {selected.component}
            {label ? ` · ${label}` : ''}
          </span>
        </div>
      ) : null}
      <GlassPane strong className="executor-chat-bar">
        <GlassOrb aria-label="Cancel pointing" onClick={onClose}>
          <Icon name="close" />
        </GlassOrb>
        <div className="executor-point-name">
          <strong>{selected?.component}</strong>
          <small>{label}</small>
        </div>
        <GlassOrb
          tone="info"
          aria-label="Comment on this"
          disabled={!selected || busy}
          onClick={() => {
            if (!selected) return;
            setBusy(true);
            void describePoint(selected.element, selected.component, overlay.current)
              .then((pointed) => {
                onClose();
                openThreadPointing(pointed);
              })
              .finally(() => setBusy(false));
          }}
        >
          <Icon name="check" />
        </GlassOrb>
      </GlassPane>
    </div>
  );
}
