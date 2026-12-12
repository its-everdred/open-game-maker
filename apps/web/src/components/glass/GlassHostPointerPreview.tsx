import { TouchOverlay } from '@gm/host';
import { useEffect, useRef } from 'react';

import { GlassPane } from './Glass';
import './glass-host-pointer-preview.css';

/** Catalogue example of the production host cursor and touch controls. */
export function GlassHostPointerPreview() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!layer.current) return;
    const overlay = new TouchOverlay({
      layer: layer.current,
      inputs: {
        actions: { cursor: 'stick', click: 'button', secondary: 'button', drag: 'button', zoom: 'axis' },
        controls: {
          gameplay: {
            layout: 'tap',
            kind: 'pointer',
            buttons: [],
            pointer: { position: 'cursor', primary: 'click', secondary: 'secondary', drag: 'drag', zoom: 'zoom' },
          },
        },
      },
      playerIndex: 0,
      touch: 'tap',
      coarsePointer: () => true,
      onFrame: () => undefined,
    });
    return () => overlay.dispose();
  }, []);

  return (
    <GlassPane className="ogm-host-pointer-preview">
      <div ref={layer} />
    </GlassPane>
  );
}
