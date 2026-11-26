import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger };

/**
 * Runs GSAP code inside a scoped context and cleans it up on unmount.
 * Skipped entirely when the visitor asked their OS for reduced motion.
 * Animations use gsap.from(), so without motion the page simply shows its final state.
 */
export function useMotion(setup, scope, deps = []) {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(setup, scope);
      return () => ctx.revert();
    });
    return () => mm.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
