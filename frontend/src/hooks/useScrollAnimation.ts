import { useEffect, type RefObject } from 'react';

type ScrollMode = 'pinned' | 'viewport';

interface ScrollProgressOptions {
  mode?: ScrollMode;
  cssVar?: string;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Writes a normalized 0..1 CSS custom property onto `ref.current` at 60fps
 * without triggering React re-renders.
 */
export function useScrollProgressVar<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: ScrollProgressOptions = {},
) {
  const { mode = 'pinned', cssVar = '--p' } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      el.style.setProperty(cssVar, '1');
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const target = ref.current;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      let progress = 0;

      if (mode === 'pinned') {
        const docTop = rect.top + window.scrollY;
        const travel = Math.max(1, target.offsetHeight - window.innerHeight);
        progress = clamp01((window.scrollY - docTop) / travel);
      } else {
        const span = Math.max(1, Math.min(target.offsetHeight, window.innerHeight * 0.85));
        progress = clamp01((window.innerHeight - rect.top) / span);
      }

      target.style.setProperty(cssVar, progress.toFixed(4));
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ref, mode, cssVar]);
}

/**
 * Tracks overall document scroll progress (0..1) into `--page-p` on `ref.current`.
 */
export function usePageScrollProgressVar<T extends HTMLElement>(ref: RefObject<T | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      el.style.setProperty('--page-p', '1');
      return;
    }

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const target = ref.current;
      if (!target) return;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = clamp01(window.scrollY / maxScroll);
      target.style.setProperty('--page-p', progress.toFixed(4));
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ref]);
}

/**
 * Observes all `[data-reveal]` elements inside `containerRef` and sets
 * `data-visible="true"` once they enter the viewport.
 */
export function useRevealObserver<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  ready = true,
) {
  useEffect(() => {
    if (!ready) return;
    const container = containerRef.current;
    if (!container) return;

    const targets = Array.from(container.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (targets.length === 0) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      for (const el of targets) {
        el.setAttribute('data-visible', 'true');
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-visible', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [containerRef, ready]);
}
