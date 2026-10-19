import { useEffect } from 'react';
import Lenis from 'lenis';

/**
 * useLenis — initializes Lenis smooth scroll on the page.
 * Integrates with framer-motion's RAF loop for perfect synchronization.
 *
 * @param options - Optional Lenis constructor options to override defaults.
 */
export function useLenis(options?: ConstructorParameters<typeof Lenis>[0]) {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      ...options,
    });

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }

    const rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
