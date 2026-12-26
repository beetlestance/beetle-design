/* The scales that show a whole viewport, or its width, in the space the stage leaves it, never above
   1 when the whole is shown. */
import { useCallback, useEffect, useState } from 'react';

const CAPTION = 30;

export function useFit(width: number, height: number) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const ref = useCallback((el: HTMLElement | null) => setElement(el), []);
  useEffect(() => {
    if (!element) return undefined;
    // The stage's room, not the element's: a zoomed board makes the element larger than it.
    const stage = element.parentElement ?? element;
    const watch = new ResizeObserver(([entry]) => entry && setSpace(entry.contentRect));
    watch.observe(stage);
    return () => watch.disconnect();
  }, [element]);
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
