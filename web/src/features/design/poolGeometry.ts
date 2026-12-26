/* What the Matrix's pool reads off the page: where a cell is, how near the middle of the grid, how
   many cells the grid can show, and whether it is being flung. */
import type { Frame } from '../review/useViewPrefs.js';
import { placeIn, type Viewport } from './matrixSize.js';
import type { Place } from './poolSlots.js';

export function placeOf(grid: HTMLElement, cell: Element, viewport: Viewport, frame: Frame | undefined): Place {
  const outer = grid.getBoundingClientRect();
  const box = cell.getBoundingClientRect();
  const { scale, left } = frame ? placeIn(box, viewport, frame) : { scale: box.height / viewport.height, left: 0 };
  const end = !cell.previousElementSibling ? 'first' : !cell.nextElementSibling ? 'last' : null;
  return {
    x: box.left - outer.left - grid.clientLeft + grid.scrollLeft,
    y: box.top - outer.top - grid.clientTop + grid.scrollTop,
    width: box.width,
    height: box.height,
    left,
    scale,
    end,
  };
}

/** Far past any distance on a screen: a cell in view comes before every cell out of it. */
const OUT_OF_VIEW = 1e7;

/** Whether any of a cell is in the grid's view. */
export const inView = (view: DOMRect, cell: DOMRect) =>
  cell.bottom > view.top && cell.top < view.bottom && cell.right > view.left && cell.left < view.right;

/** The smaller, the sooner: the cells in view first, the middle of the grid before its edges. */
export function orderOf(view: DOMRect, cell: DOMRect): number {
  const seen = inView(view, cell);
  const x = cell.left + cell.width / 2 - (view.left + view.width / 2);
  const y = cell.top + cell.height / 2 - (view.top + view.height / 2);
  return (seen ? 0 : OUT_OF_VIEW) + Math.hypot(x, y);
}

/** The most cells like this one that the grid can show at once. No spare row: each page is memory,
    and a row part way in already stands past both edges. */
export function capacityOf(grid: HTMLElement, cell: HTMLElement): number | undefined {
  const cells = cell.parentElement;
  const row = cell.closest<HTMLElement>('.dz-mxrow');
  if (!cells || !row || !cell.offsetHeight) return undefined;
  // Below a desktop each theme takes a line of its row.
  const lines = Math.max(1, Math.round(cells.offsetHeight / cell.offsetHeight));
  const pitch = (row.offsetHeight + (Number.parseFloat(getComputedStyle(row).marginBottom) || 0)) / lines;
  const widths = [...cells.children].map((c) => (c as HTMLElement).offsetWidth).filter(Boolean);
  const across = Math.min(Math.ceil(widths.length / lines), Math.ceil(grid.clientWidth / Math.min(...widths)) + 1);
  // One more row than fits: one cut at the top and another at the bottom.
  return (Math.ceil(grid.clientHeight / pitch) + 1) * across;
}

/** Faster than this the grid is passing by, and nothing new is drawn for it. */
const FLING = 2500;
/** Long enough that one notch of a wheel is not a fling. */
const OVER_MS = 100;

/** Tells a fling from the scroll positions it is given. */
export function scrollSpeed() {
  let at: { top: number; left: number } | undefined;
  let moves: { when: number; by: number }[] = [];
  const recent = () => {
    const since = performance.now() - OVER_MS;
    moves = moves.filter((move) => move.when > since);
    return moves.reduce((sum, move) => sum + move.by, 0);
  };
  return {
    moved: ({ scrollTop: top, scrollLeft: left }: HTMLElement) => {
      const by = at ? Math.hypot(top - at.top, left - at.left) : 0;
      at = { top, left };
      moves.push({ when: performance.now(), by });
    },
    fast: () => recent() > (FLING * OVER_MS) / 1000,
  };
}
