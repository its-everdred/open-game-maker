import { useEffect, useRef, type RefObject } from 'react';

// One listener and one frame for every opted-in card. Measure all wrappers before writing any styles.
const cards = new Set<HTMLElement>();
let frame = 0;
let motion: MediaQueryList | undefined;
let activeGlides = 0;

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
  if (activeGlides && !motion?.matches) refreshScrollParallax();
}

export function refreshScrollParallax() {
  if (!frame && cards.size) frame = requestAnimationFrame(update);
}

// Cell glides change the measured viewport positions even when the page isn't scrolling.
export function refreshScrollParallaxDuring(animations: readonly Pick<Animation, 'finished'>[]) {
  refreshScrollParallax();
  if (!animations.length) return;
  activeGlides += 1;
  void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    activeGlides -= 1;
    refreshScrollParallax();
  });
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
    const finishResume = (event: AnimationEvent) => {
      if (event.animationName.startsWith('ogm-parallax-resume-')) delete card.dataset.parallaxResuming;
    };
    if (wasDisabled.current && !motion?.matches) {
      card.dataset.parallaxResuming = '';
      card.addEventListener('animationend', finishResume);
      card.addEventListener('animationcancel', finishResume);
    }
    refreshScrollParallax();
    return () => {
      cards.delete(card);
      delete card.dataset.parallaxResuming;
      card.removeEventListener('animationend', finishResume);
      card.removeEventListener('animationcancel', finishResume);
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
