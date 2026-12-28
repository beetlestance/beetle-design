/* The boards of one stage as its layout changes: each goes from where it stood to its new place and
   size, by transform alone, which the page in it is not told of, and one that was not there comes
   in. A board says which it is by `data-board`; one that lies on another by `data-over`. What stood
   as a board and now lies on another is drawn back from the whole of it to the part it covers. */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { atOnce, EASE, seconds } from './motion.js';

type Places = Map<string, DOMRect>;

/** How long after a layout its boards may still be given their size. */
const SETTLES_MS = 60;

const timed = () => ({ duration: seconds('move') * 1000, easing: `cubic-bezier(${EASE.join(', ')})` });

function placesOf(stage: Element): Places {
  const places: Places = new Map();
  for (const board of stage.querySelectorAll<HTMLElement>('[data-board], [data-over]')) {
    const box = board.getBoundingClientRect();
    if (box.width > 0 && !board.closest('.dz-unseen'))
      places.set((board.dataset.board ?? board.dataset.over) as string, box);
  }
  return places;
}

/** From nothing to however much of it shows. */
const comeIn = (board: HTMLElement) => board.animate([{ opacity: 0, offset: 0 }], timed());

function go(board: HTMLElement, from: DOMRect | undefined) {
  const to = board.getBoundingClientRect();
  if (!to.width) return;
  if (!from) return void comeIn(board);
  const start = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  board.animate([{ transform: start, transformOrigin: '0 0', offset: 0 }], timed());
}

function moved(stage: Element, before: Places, now: Places) {
  const overs = [...stage.querySelectorAll<HTMLElement>('[data-over]')];
  // Under what stood in the same place: it is uncovered, not brought in.
  const covered = overs.some((over) => before.has(over.dataset.over as string));
  for (const board of stage.querySelectorAll<HTMLElement>('[data-board]')) {
    const name = board.dataset.board as string;
    if (now.has(name) && (before.has(name) || !covered)) go(board, before.get(name));
  }
  for (const over of overs)
    if (!before.has(over.dataset.over as string)) comeIn(over);
    else over.animate([{ clipPath: 'inset(0 0 0 0%)', opacity: 1, offset: 0 }], timed());
}

const stopped = (board: Element) => board.getAnimations().forEach((one) => one.cancel());

/** `layout` names how the boards stand; anything else that moves them moves them at once. */
export function useBoardMoves(stage: RefObject<HTMLElement | null>, layout: string): void {
  const last = useRef<{ layout: string; places: Places }>(undefined);
  const move = useRef<{ from: Places; began: number }>(undefined);
  useLayoutEffect(() => {
    const node = stage.current;
    if (!node) return;
    const before = last.current;
    if (before && before.layout !== layout) move.current = { from: before.places, began: performance.now() };
    // The zoom follows the layout a moment later: the same move, to where the boards now belong.
    const on = move.current && performance.now() - move.current.began < SETTLES_MS ? move.current : undefined;
    if (on) for (const board of node.querySelectorAll('[data-board], [data-over]')) stopped(board);
    const places = placesOf(node);
    last.current = { layout, places };
    if (on && !atOnce()) moved(node, on.from, places);
  });
}
