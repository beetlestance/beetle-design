/* The scales that show a whole viewport, or its width, in the space the stage leaves it, never above
   1 when the whole is shown. */
import { useCallback, useLayoutEffect, useState } from 'react';

const CAPTION = 30;
/** Between two sides (`.dz-sides`). */
const GAP = 16;

/** The room inside an element's padding, as a ResizeObserver says it. */
function roomOf(element: Element) {
  const style = getComputedStyle(element);
  const across = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const down = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  return { width: element.clientWidth - across, height: element.clientHeight - down };
}

/** `across`: how many sides share the stage, for one that can grow past its share; the room is then
    the stage's, whatever the sides hold. `gap`: what stands between them, not scaled. `caption`: the
    room kept for the line above the page, none where it is not shown. */
export function useFit(width: number, height: number, across?: number, { gap = GAP, caption = CAPTION } = {}) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const ref = useCallback((el: HTMLElement | null) => setElement(el), []);
  useLayoutEffect(() => {
    if (!element) return undefined;
    // The stage's room, not the element's: a zoomed board makes the element larger than it.
    const stage = (across === undefined ? null : element.closest('.dz-stage')) ?? element.parentElement ?? element;
    const n = across ?? 1;
    const take = ({ width: all, height: high }: { width: number; height: number }) => {
      const next = { width: (all - gap * (n - 1)) / n, height: high };
      setSpace((was) => (was.width === next.width && was.height === next.height ? was : next));
    };
    // Read with every draw as well, so that the board has its new size in the draw that makes it
    // room, which is what it glides from.
    take(roomOf(stage));
    const watch = new ResizeObserver(([entry]) => entry && take(entry.contentRect));
    watch.observe(stage);
    return () => watch.disconnect();
  });
  const scale = Math.min(1, space.width / width, (space.height - caption) / height);
  /** As large as fits with nothing else there, however much that is. */
  const filled = Math.min(space.width / width, space.height / height);
  return {
    ref,
    /** The room there is, under the caption. */
    room: { width: space.width, height: Math.max(0, space.height - caption) },
    scale: Math.max(0.05, scale),
    wide: Math.max(0.05, space.width / width),
    filled: Math.max(0.05, filled),
  };
}
