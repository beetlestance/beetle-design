/* Where a floating card goes beside the thing it is about, inside the band between the top bar and
   the bottom bar, in window coordinates. Pure. */

export interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Side = 'right' | 'left' | 'above' | 'below';

export interface Spot {
  left: number;
  top: number;
}

/** Under the top bar's pills, above the dock, as the stage's padding. */
const TOP = 76;
const BOTTOM = 84;
const SIDE = 16;

export const bandOf = (view: Size): Edges => ({
  left: SIDE,
  top: Math.min(TOP, view.height / 5),
  right: view.width - SIDE,
  bottom: view.height - Math.min(BOTTOM, view.height / 5),
});

const within = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/** The first of `sides` where the card fits in `free`, `gap` away from `target`. */
export function placeBeside(
  target: Edges,
  size: Size,
  free: Edges,
  { sides, gap }: { sides: Side[]; gap: number },
): Spot | undefined {
  const maxLeft = free.right - size.width;
  const maxTop = free.bottom - size.height;
  if (maxLeft < free.left || maxTop < free.top) return undefined;
  const alongX = within(target.left, free.left, maxLeft);
  const alongY = within(target.top, free.top, maxTop);
  const spots: Record<Side, Spot> = {
    right: { left: Math.max(free.left, target.right + gap), top: alongY },
    left: { left: Math.min(maxLeft, target.left - gap - size.width), top: alongY },
    above: { left: alongX, top: Math.min(maxTop, target.top - gap - size.height) },
    below: { left: alongX, top: Math.max(free.top, target.bottom + gap) },
  };
  const side = sides.find((s) => {
    const { left, top } = spots[s];
    return left >= free.left && left <= maxLeft && top >= free.top && top <= maxTop;
  });
  return side && spots[side];
}

/** The corner of `free` farthest from a point, for a target too large to stand beside. */
export function cornerAway(point: { x: number; y: number }, size: Size, free: Edges): Spot {
  return {
    left: point.x > (free.left + free.right) / 2 ? free.left : Math.max(free.left, free.right - size.width),
    top: point.y > (free.top + free.bottom) / 2 ? free.top : Math.max(free.top, free.bottom - size.height),
  };
}
