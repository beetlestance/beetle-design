/* Which frames are worth drawing: those on or near the screen, and for a while those that were
   (`kept.ts`). */
import { useCallback, useRef, useEffect, useState } from 'react';
import type { Kept } from './kept.js';

/** Frames this near above or below the screen are drawn before they are scrolled to. */
const NEAR = '240px 0px';

interface Watch {
  observer: IntersectionObserver;
  told: Map<Element, (seen: boolean) => void>;
}

/** One observer for all that one root shows. */
const nearby = new WeakMap<Element | Document, Watch>();
const visible = new WeakMap<Element | Document, Watch>();

function watchOf(root: Element | Document, margin: 'near' | 'visible'): Watch {
  const watches = margin === 'near' ? nearby : visible;
  const found = watches.get(root);
  if (found) return found;
  const told: Watch['told'] = new Map();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) told.get(target)?.(isIntersecting);
    },
    { root, rootMargin: margin === 'near' ? NEAR : '0px' },
  );
  const watch = { observer, told };
  watches.set(root, watch);
  return watch;
}

/** Whether the element `ref` is given is on or near what `root` shows; `document` for the window. */
export function useOnScreen(root: Element | Document | null, initial = false, margin: 'near' | 'visible' = 'near') {
  const [seen, setSeen] = useState(initial);
  const stop = useRef<() => void>(undefined);
  // Ref callbacks also work for elements measured by a parent ref. No render to store the node.
  const ref = useCallback(
    (element: Element | null) => {
      stop.current?.();
      stop.current = undefined;
      if (!element || !root) return;
      const { observer, told } = watchOf(root, margin);
      told.set(element, setSeen);
      observer.observe(element);
      stop.current = () => {
        told.delete(element);
        observer.unobserve(element);
      };
    },
    [root, margin],
  );
  return { ref, seen };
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
