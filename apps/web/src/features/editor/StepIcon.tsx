/** Minus and plus for step buttons, drawn as SVG so the glyph is centred in its orb (gm-glass: icons, not letters). */
export function StepIcon({ direction }: { direction: -1 | 1 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={direction < 0 ? 'M5 12h14' : 'M5 12h14M12 5v14'} />
    </svg>
  );
}
