import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface ScrollView {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The scroll box's position and size; the window's size when the box has no layout yet. */
function measure(el: HTMLElement): ScrollView {
  return {
    top: el.scrollTop,
    left: el.scrollLeft,
    width: el.clientWidth || window.innerWidth,
    height: el.clientHeight || window.innerHeight,
  };
}

/** Tracks a scroll box's position and size, so the grid renders only what is on screen.
    `scrollTo` moves the box and updates the view at once, without waiting for a scroll event;
    `latest` is the view as of now, for handlers that run before the next render. */
export function useWindow<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const latest = useRef<ScrollView>({ top: 0, left: 0, width: 0, height: 0 });
  const [view, setView] = useState<ScrollView>(latest.current);
  const apply = useCallback((next: ScrollView) => {
    latest.current = next;
    setView(next);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => apply(measure(el));
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : undefined;
    observer?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [apply]);
  const scrollTo = useCallback(
    (top: number, left: number) => {
      const el = ref.current;
      if (!el) return;
      el.scrollTop = top;
      el.scrollLeft = left;
      apply({ ...measure(el), top, left });
    },
    [apply],
  );
  return { ref, view, latest, scrollTo };
}
