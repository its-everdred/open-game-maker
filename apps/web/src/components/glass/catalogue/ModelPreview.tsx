import { useEffect, useRef, useState } from 'react';
import { GlassButton, GlassPane } from '../Glass';
import { GlassSlider } from '../GlassForms';
import { AnimationStage } from './animation-stage';
import { PreviewIcon } from './PreviewIcon';
import './preview-license.css';
import './model-preview.css';

export function ModelPreview({ source, title, license }: { source: string; title: string; license?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<AnimationStage | null>(null);
  const angle = useRef(0);
  const turning = useRef(true);
  const zoomRef = useRef(1);
  const [rotation, setRotation] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!canvas.current) return;
    let view: AnimationStage;
    try {
      view = new AnimationStage(canvas.current);
    } catch {
      setError(true);
      return;
    }
    stage.current = view;
    view.setZoom(zoomRef.current);
    let live = true;
    setError(false);
    void view.load(source).catch(() => {
      if (live) setError(true);
    });
    let previous: number | undefined;
    let frame = 0;
    let lastUpdate = 0;
    const draw = (time: number) => {
      if (previous !== undefined && turning.current)
        angle.current = (angle.current + (time - previous) * 0.0003) % (2 * Math.PI);
      previous = time;
      view.setRotation(angle.current);
      view.render(0, false);
      if (time - lastUpdate >= 100) {
        setRotation((angle.current * 180) / Math.PI);
        lastUpdate = time;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      view.dispose();
      stage.current = null;
    };
  }, [source]);
  const changeZoom = (next: number) => {
    const bounded = Math.max(1, Math.min(3, next));
    zoomRef.current = bounded;
    stage.current?.setZoom(bounded);
    setZoom(bounded);
  };
  return (
    <div className="ogm-model-preview">
      <div className="ogm-model-stage">
        <canvas ref={canvas} aria-label={title} />
        {license && <span className="ogm-preview-license">{license}</span>}
        <GlassPane className="ogm-model-zoom">
          <GlassButton embedded aria-label="Zoom in" onClick={() => changeZoom(zoom + 0.5)}>
            <PreviewIcon name="zoom-in" />
          </GlassButton>
          <GlassButton embedded aria-label="Zoom out" onClick={() => changeZoom(zoom - 0.5)}>
            <PreviewIcon name="zoom-out" />
          </GlassButton>
        </GlassPane>
      </div>
      {error && <p role="alert">Preview unavailable</p>}
      <GlassPane className="ogm-model-controls">
        <GlassButton
          embedded
          aria-label={playing ? 'Turntable on' : 'Turntable off'}
          aria-pressed={playing}
          onClick={() => {
            turning.current = !playing;
            setPlaying(!playing);
          }}
        >
          <PreviewIcon name="turn" />
        </GlassButton>
        <GlassSlider
          aria-label="Rotation"
          min={0}
          max={360}
          step="any"
          value={rotation}
          onChange={(event) => {
            const degrees = Number(event.currentTarget.value);
            angle.current = (degrees * Math.PI) / 180;
            setRotation(degrees);
          }}
        />
        <span>{Math.round(rotation)}°</span>
      </GlassPane>
    </div>
  );
}
