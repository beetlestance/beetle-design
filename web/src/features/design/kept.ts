/* Cells that scrolled away stay drawn, so scrolling back shows them at once; the ones away longest
   are let go first. */

/** Each is a page in memory, so a narrow or touch-only device, which has less of it, keeps fewer. */
const keptAway = () => (window.matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 30 : 90);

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
  };
}

export type Kept = ReturnType<typeof createKept>;
