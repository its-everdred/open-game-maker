import { useRef, useState, type PointerEvent } from 'react';
import { GlassButton, GlassPane } from '../Glass';
import { PreviewIcon } from './PreviewIcon';
import './map-preview.css';

/** A high-resolution map image that can be enlarged with touch or buttons. */
export function MapPreview({
  source,
  title,
  pack,
  license,
}: {
  source: string;
  title: string;
  pack: string;
  license: string;
}) {
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | undefined>(undefined);
  const distance = () => {
    const points = [...pointers.current.values()];
    return points.length === 2 ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y) : 0;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) pinch.current = { distance: distance(), zoom };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current && pinch.current.distance > 0 && pointers.current.size === 2) {
      setZoom(Math.max(1, Math.min(3, (pinch.current.zoom * distance()) / pinch.current.distance)));
    }
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    pinch.current = undefined;
  };
  return (
    <div className="ogm-map-preview" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <img
        className="ogm-map-image"
        src={source}
        alt={title}
        style={{ transform: `scale(${zoom})` }}
        draggable={false}
      />
      <GlassPane className="ogm-map-controls">
        <GlassButton embedded aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(3, value + 0.5))}>
          <PreviewIcon name="zoom-in" />
        </GlassButton>
        <GlassButton embedded aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(1, value - 0.5))}>
          <PreviewIcon name="zoom-out" />
        </GlassButton>
      </GlassPane>
      <GlassPane className="ogm-map-summary">
        <img src={source} alt="" />
        <div>
          <strong>{title}</strong>
          <small>{pack}</small>
          <span>{license}</span>
        </div>
        <span>{Math.round(zoom * 100)}%</span>
      </GlassPane>
    </div>
  );
}
