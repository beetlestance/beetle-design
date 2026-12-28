/* The scales that show a whole viewport, or its width, in the space the stage leaves it, never above
   1 when the whole is shown. */
import { useCallback, useEffect, useState } from 'react';

const CAPTION = 30;
/** Between two sides (`.dz-sides`). */
const GAP = 16;

/** `across`: how many sides share the stage, for one that can grow past its share; the room is then
    the stage's, whatever the sides hold. `gap`: what stands between them, not scaled. */
export function useFit(width: number, height: number, across?: number, gap = GAP) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const ref = useCallback((el: HTMLElement | null) => setElement(el), []);
  useEffect(() => {
    if (!element) return undefined;
    // The stage's room, not the element's: a zoomed board makes the element larger than it.
    const stage = (across === undefined ? null : element.closest('.dz-stage')) ?? element.parentElement ?? element;
    const n = across ?? 1;
    const watch = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width: all, height: high } = entry.contentRect;
      setSpace({ width: (all - gap * (n - 1)) / n, height: high });
    });
    watch.observe(stage);
    return () => watch.disconnect();
  }, [element, across, gap]);
  const scale = Math.min(1, space.width / width, (space.height - CAPTION) / height);
  /** As large as fits with nothing else there, however much that is. */
  const filled = Math.min(space.width / width, space.height / height);
  return {
    ref,
    /** The room there is, under the caption. */
    room: { width: space.width, height: Math.max(0, space.height - CAPTION) },
    scale: Math.max(0.05, scale),
    wide: Math.max(0.05, space.width / width),
    filled: Math.max(0.05, filled),
  };
}
