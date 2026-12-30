import { useEffect, type RefObject } from 'react';
import { revealInScroller } from './tabScroll';

/** @summary Slide a sub-nav's `aria-current` link into view, until the reader moves the strip. */
export function useRevealCurrentLink(
  scrollerRef: RefObject<HTMLElement | null>,
  revealKey: string
): void {
  useEffect(() => {
    const scroller = scrollerRef.current;
    const frame = scroller?.parentElement;
    if (!scroller || !frame) return;
    const reveal = () => {
      const current = scroller.querySelector('[aria-current="page"]');
      if (current) revealInScroller(scroller, current);
    };
    reveal();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);
    observer?.observe(scroller);
    const list = scroller.firstElementChild;
    if (list) observer?.observe(list);
    const stop = () => observer?.disconnect();
    frame.addEventListener('pointerdown', stop, { passive: true });
    frame.addEventListener('wheel', stop, { passive: true });
    return () => {
      stop();
      frame.removeEventListener('pointerdown', stop);
      frame.removeEventListener('wheel', stop);
    };
  }, [scrollerRef, revealKey]);
}
