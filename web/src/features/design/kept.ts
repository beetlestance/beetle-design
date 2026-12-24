/* Cells that scrolled away stay drawn, so scrolling back shows them at once; the ones away longest
   are let go first. */

/** Each is a page in memory. */
const KEPT_AWAY = 90;

export function createKept(limit = KEPT_AWAY) {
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
  };
}

export type Kept = ReturnType<typeof createKept>;
