import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';

type Props = {
  /** The game frame as it looked with the saved values. */
  before: string;
  /** The element the live game fills; the compare layer covers it exactly. */
  root: HTMLElement;
};

/** Before/after split over the live game: saved look left of the divider, the live frame right of it. */
export function SplitCompare({ before, root }: Props) {
  const [split, setSplit] = useState(50);
  const layer = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [handleTop, setHandleTop] = useState<number>();
  // A full-width panel (phone portrait) covers the lower game, so the handle centres on the part still visible.
  useLayoutEffect(() => {
    const place = () => {
      const box = root.getBoundingClientRect();
      const panel = document.querySelector('.dev-panel')?.getBoundingClientRect();
      const covers = panel && panel.left <= box.left + 1 && panel.right >= box.right - 1 && panel.top > box.top;
      setHandleTop(covers ? (Math.min(panel.top, box.bottom) - box.top) / 2 : undefined);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place);
    observer?.observe(root);
    const panel = document.querySelector('.dev-panel');
    if (panel) observer?.observe(panel);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [root]);
  const moveTo = (clientX: number) => {
    const box = layer.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    setSplit(clamp(((clientX - box.left) / box.width) * 100));
  };
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragging.current) moveTo(event.clientX);
  };
  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    dragging.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 10 : 2;
    const next =
      event.key === 'ArrowLeft'
        ? split - step
        : event.key === 'ArrowRight'
          ? split + step
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 100
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setSplit(clamp(next));
  };
  return createPortal(
    <div className="dev-compare" ref={layer} aria-label="Before and after compare">
      <img className="dev-compare-before" src={before} alt="" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
      <span className="dev-compare-line" aria-hidden="true" style={{ left: `${split}%` }} />
      <button
        type="button"
        className="ogm-glass-orb ogm-tone-glass ogm-size-md dev-compare-handle"
        role="slider"
        aria-label="Drag to compare"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        style={{ left: `${split}%`, top: handleTop === undefined ? undefined : `${handleTop}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
        </svg>
      </button>
      <span className="dev-compare-tag is-saved">SAVED</span>
      <span className="dev-compare-tag is-now">NOW</span>
    </div>,
    root,
  );
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, value));
}
