import { GlassSlider } from '../../components/glass';
import './text-size.css';

/** The one text-size control: app Settings and in-game Accessibility both use it. */
export function TextSizeSlider({ value, onChange }: { value: number; onChange(value: number): void }) {
  return (
    <label className="text-size">
      <span aria-hidden="true">A</span>
      <GlassSlider
        aria-label="Text size"
        min={0.8}
        max={1.6}
        step={0.1}
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
      <span aria-hidden="true">A</span>
    </label>
  );
}
