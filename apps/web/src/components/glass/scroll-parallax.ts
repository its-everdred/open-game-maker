import { useEffect, useRef, type RefObject } from 'react';

// One listener and one frame for every opted-in card. Measure all wrappers before writing any styles.
const cards = new Set<HTMLElement>();
let frame = 0;
let motion: MediaQueryList | undefined;

function update() {
  frame = 0;
  const height = window.innerHeight;
  const values = [...cards].map((card) => {
    const rect = card.getBoundingClientRect();
    const position = height ? Math.max(-1, Math.min(1, (rect.top + rect.height / 2 - height / 2) / (height / 2))) : 0;
    return { card, position: motion?.matches ? 0 : position, height: rect.height };
  });
  for (const { card, position, height } of values) {
    card.style.setProperty('--scroll-tilt', `${(position * -3).toFixed(2)}deg`);
    card.style.setProperty('--scroll-art-shift', `${(position * Math.min(4, height * 0.02)).toFixed(2)}px`);
    card.style.setProperty('--scroll-art-scale', `${(1 + Math.abs(position) * 0.04).toFixed(3)}`);
  }
}

export function refreshScrollParallax() {
  if (!frame) frame = requestAnimationFrame(update);
}

export function useScrollParallax(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  const wasDisabled = useRef(false);
  useEffect(() => {
    const card = ref.current;
    if (!enabled) {
      wasDisabled.current = true;
      return;
    }
    if (!card || typeof window.matchMedia !== 'function') return;
    if (!cards.size) {
      motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      motion.addEventListener?.('change', refreshScrollParallax);
      window.addEventListener('scroll', refreshScrollParallax, { passive: true, capture: true });
      window.addEventListener('resize', refreshScrollParallax);
    }
    cards.add(card);
    if (wasDisabled.current) card.dataset.parallaxResuming = '';
    refreshScrollParallax();
    return () => {
      cards.delete(card);
      delete card.dataset.parallaxResuming;
      card.style.removeProperty('--scroll-tilt');
      card.style.removeProperty('--scroll-art-shift');
      card.style.removeProperty('--scroll-art-scale');
      if (!cards.size) {
        window.removeEventListener('scroll', refreshScrollParallax, true);
        window.removeEventListener('resize', refreshScrollParallax);
        motion?.removeEventListener?.('change', refreshScrollParallax);
        motion = undefined;
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
  }, [ref, enabled]);
}
