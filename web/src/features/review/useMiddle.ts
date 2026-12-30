/* A board larger than its stage opens with its middle in the middle of the stage, and stays so as
   its size changes, until something else scrolls the stage: the reader, a free zoom, or a link to an
   element. A stage that says `data-top` is read from its top. */
import { useCallback, useLayoutEffect, useRef } from 'react';

/** The stage of the screen `root` is in: its root, round it or in it. Not the first on the page: the
    view before can still be there, hidden and without a size. */
export const stageOf = (root: HTMLElement, selector: string) =>
  root.closest<HTMLElement>(selector) ?? root.querySelector<HTMLElement>(selector);

interface Kept {
  held: boolean;
  /** Where it was last put, and the sizes it was put for; undefined until it has been. */
  at?: { left: number; top: number; size: string } | undefined;
}

function keep(stage: HTMLElement, kept: Kept) {
  if (!kept.held || stage.hasAttribute('data-top')) return;
  const size = [stage.scrollWidth, stage.scrollHeight, stage.clientWidth, stage.clientHeight].join();
  const { at } = kept;
  // Moved with nothing resized: somebody scrolled it.
  if (at && at.size === size && Math.abs(stage.scrollLeft - at.left) + Math.abs(stage.scrollTop - at.top) > 2) {
    kept.held = false;
    return;
  }
  stage.scrollLeft = Math.round((stage.scrollWidth - stage.clientWidth) / 2);
  stage.scrollTop = Math.round((stage.scrollHeight - stage.clientHeight) / 2);
  kept.at = { left: stage.scrollLeft, top: stage.scrollTop, size };
}

/** `selector` finds the stage under `root`, undefined where the boards are not held; `id` names what
    is on it. */
export function useMiddle(root: HTMLElement | null, selector: string | undefined, id: string | undefined) {
  const kept = useRef<Kept>({ held: true });
  const of = useRef(id);
  useLayoutEffect(() => {
    if (of.current !== id) kept.current = { held: true };
    of.current = id;
    if (!root || selector === undefined) return undefined;
    const put = () => {
      const stage = stageOf(root, selector);
      if (stage) keep(stage, kept.current);
    };
    const resized = new ResizeObserver(put);
    resized.observe(root);
    const drawn = new MutationObserver(put);
    drawn.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    // A scroll does not bubble: it is caught on its way down.
    root.addEventListener('scroll', put, true);
    put();
    return () => {
      resized.disconnect();
      drawn.disconnect();
      root.removeEventListener('scroll', put, true);
    };
  }, [root, selector, id]);
  /** Let go: the point under the pointer is kept instead. */
  const release = useCallback(() => {
    kept.current.held = false;
  }, []);
  /** Held again, as a chosen size is. */
  const again = useCallback(() => {
    kept.current = { held: true };
  }, []);
  return { release, again };
}
