/* Frames that scrolled away stay drawn, so scrolling back shows them at once; the ones away longest
   are let go first, and all of them once the tab has been left hidden. */
import { useEffect, useState } from 'react';

/** Each is a page in memory, so a narrow or touch-only device, which has less of it, keeps fewer. */
export const keptAway = () => (window.matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 30 : 90);

/** A tab hidden this long lets go of everything it keeps away from the screen. */
const HIDDEN_MS = 5 * 60_000;

export function createKept(limit = keptAway()) {
  const away = new Map<object, () => void>();
  return {
    /** The cell is on screen again. */
    back: (cell: object) => void away.delete(cell),
    /** The cell left the screen; `letGo` is called when too many others left after it. */
    leave: (cell: object, letGo: () => void) => {
      away.set(cell, letGo);
      const [oldest] = away;
      if (away.size <= limit || !oldest) return;
      away.delete(oldest[0]);
      oldest[1]();
    },
    /** Lets go of every cell away from the screen. */
    release: () => {
      const all = [...away.values()];
      away.clear();
      for (const letGo of all) letGo();
    },
  };
}

export type Kept = ReturnType<typeof createKept>;

/** Calls `release` when the tab has been hidden for `HIDDEN_MS`. A background tab's timer may run
    late or not at all, so coming back that long after counts too; coming back sooner cancels it. */
function releaseWhenHidden(release: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let since: number | undefined;
  const changed = () => {
    clearTimeout(timer);
    if (document.visibilityState === 'hidden') {
      since = Date.now();
      timer = setTimeout(release, HIDDEN_MS);
      return;
    }
    if (since !== undefined && Date.now() - since >= HIDDEN_MS) release();
    since = undefined;
  };
  document.addEventListener('visibilitychange', changed);
  changed();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', changed);
  };
}

/** One view's kept cells, up to `limit` of them away from the screen. */
export function useKept(limit?: number) {
  const [kept] = useState(() => createKept(limit));
  useEffect(() => releaseWhenHidden(kept.release), [kept]);
  return kept;
}
