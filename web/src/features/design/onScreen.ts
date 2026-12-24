/* Which frames are worth drawing: those on or near the screen, and for a while those that were
   (`kept.ts`). */
import { useEffect, useState } from 'react';
import type { Kept } from './kept.js';

/** Frames this near above or below the screen are drawn before they are scrolled to. */
const NEAR = '240px 0px';

/** Whether the element `ref` is given is on or near what `root` shows; `document` for the window. */
export function useOnScreen(root: Element | Document | null) {
  const [element, setElement] = useState<Element | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!element || !root) return undefined;
    const observer = new IntersectionObserver(([entry]) => setSeen(Boolean(entry?.isIntersecting)), {
      root,
      rootMargin: NEAR,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, root]);
  return { ref: setElement, seen };
}

/** Whether the cell is drawn: while on or near the screen, and after that until it is let go.
    Kept for one `look` only: a cell away from the screen is not drawn again when that changes, and
    not at once for all of them when the earlier look returns. */
export function useLive(seen: boolean, kept: Kept, look: string) {
  const [cell] = useState(() => ({}));
  const [drawn, setDrawn] = useState<string>();
  if (!seen && drawn !== undefined && drawn !== look) setDrawn(undefined);
  useEffect(() => {
    if (!seen) return undefined;
    kept.back(cell);
    setDrawn(look);
    return () => kept.leave(cell, () => setDrawn(undefined));
  }, [seen, kept, cell, look]);
  useEffect(() => () => kept.back(cell), [kept, cell]);
  return seen || drawn === look;
}
