import '../../components/glass/ambient.css';

/** The viewport backdrop animates. Catalogue specimens hold the first frame for comparison. */
export function GlowBackdrop({ specimen = false }: { specimen?: boolean }) {
  return (
    <div
      className={specimen ? 'glow-backdrop is-specimen' : 'glow-backdrop'}
      aria-hidden="true"
      data-gm-overlay-allowed
    />
  );
}
