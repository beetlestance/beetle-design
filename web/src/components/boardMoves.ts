/* The boards of one stage as its layout changes: each goes from where it stood to its new place and
   size, by transform alone, which the page in it is not told of, and one that was not there comes
   in. A board says which it is by `data-board`; one that lies on another by `data-over`. What stood
   as a board and now lies on another is drawn back from the whole of it to the part it covers.

   Any other change of an artboard's place or size (Fit, Width, 1:1, + and −, a viewport, a panel, a
   way of comparing) is followed from the press that asked for it (`followBoards`). Pinch and wheel
   stay under the fingers. */
import { animate } from 'motion/mini';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { atOnce, EASE, seconds, still } from './motion.js';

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

/** The artboards: live pages, screenshots, and the Matrix, whose pictures keep their size. */
const PAGES = '.dz-stage .dz-fw, .rv-stage .dz-fw, .rv-stage .shot-box, .vr-main .vr-page[data-w]';
const SHOWN = `${PAGES}, .mx-main`;
/** More boards than are on a stage to be looked at are left where they are put. */
const MOST = 12;
/** How long after a press what it asked for may still be drawn. */
const WITHIN = 600;

const gone = (node: Element) => node.getAnimations().forEach((one) => one.cancel());

/** Room round a board for its ring and shadow, which a clip would cut off. */
const AROUND = '-64px';

/** A board whose page is laid out as it will be, from the box it had: by `translate` to its place,
    and one that grows is uncovered. Nothing is stretched, and its layout does not change on the
    way. */
export function resize(board: HTMLElement, from: DOMRect): void {
  const to = board.getBoundingClientRect();
  if (!to.width) return;
  const past = (less: number) => (less > 0 ? `${less}px` : AROUND);
  const [right, bottom] = [past(to.width - from.width), past(to.height - from.height)];
  board.animate(
    [
      { translate: `${from.x - to.x}px ${from.y - to.y}px`, clipPath: `inset(${AROUND} ${right} ${bottom} ${AROUND})` },
      { translate: '0px 0px', clipPath: `inset(${AROUND} ${AROUND} ${AROUND} ${AROUND})` },
    ],
    timed(),
  );
}

/** A board that fills the stage (`data-fills`) changes its shape with the room it has. */
const reshaped = (board: Element, from: DOMRect, to: DOMRect) =>
  board.matches('[data-fills]') && Math.abs(from.width / to.width - from.height / to.height) > 0.01;

/** A board from the box it had to the one it has now, by transform alone but for one that changes
    its shape. */
function glide(board: HTMLElement, from: DOMRect) {
  // Where it is to stand, not where a move under way has it.
  gone(board);
  const to = board.getBoundingClientRect();
  const off = [from.x - to.x, from.y - to.y, from.width - to.width, from.height - to.height];
  if (!to.width || !from.width || off.every((d) => Math.abs(d) <= 0.5)) return;
  if (reshaped(board, from, to)) return resize(board, from);
  const size = board.matches('.mx-main') ? '' : ` scale(${from.width / to.width}, ${from.height / to.height})`;
  const start = `translate(${from.x - to.x}px, ${from.y - to.y}px)${size}`;
  board.style.transformOrigin = '0 0';
  void animate(board, { transform: [start, 'none'] }, { duration: seconds('move'), ease: [...EASE] }).then(() => {
    board.style.removeProperty('transform');
    board.style.removeProperty('transform-origin');
  });
}

/** Where it is laid out, whatever a transform or a scroll does to what is seen. */
function laid(node: HTMLElement): string {
  let [x, y] = [0, 0];
  for (let at: Element | null = node; at instanceof HTMLElement; at = at.offsetParent) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return `${x} ${y} ${node.offsetWidth} ${node.offsetHeight}`;
}

interface Stood {
  node: HTMLElement;
  /** The view it is in (Held.tsx moves one view's boards to another's itself). */
  view: Element | null;
  box: DOMRect;
  laid: string;
}

/** One number for each view, however the views on the page change. */
const views = new WeakMap<Element, number>();
let counted = 0;

function viewNumber(view: Element | null): number {
  if (!view) return 0;
  if (!views.has(view)) views.set(view, ++counted);
  return views.get(view) as number;
}

/** The boards on view, each by its view and its name or its turn in it. */
function standing(): Map<string, Stood> {
  const stood = new Map<string, Stood>();
  const turns = new Map<Element | null, number>();
  for (const node of document.querySelectorAll<HTMLElement>(SHOWN)) {
    if (stood.size >= MOST) break;
    // A drawing held until the next is ready stays as it is (FilledStage.tsx).
    if (node.closest('[inert], .is-leaving, .held.is-over, .is-held')) continue;
    const view = node.closest('.held');
    const turn = turns.get(view) ?? 0;
    turns.set(view, turn + 1);
    const name = node.dataset.board ?? String(turn);
    stood.set(`${viewNumber(view)} ${name}`, { node, view, box: node.getBoundingClientRect(), laid: laid(node) });
  }
  return stood;
}

/** Each board that was laid out anew goes there from where it was seen; one more in a view that
    had boards comes in. */
function follow(before: Map<string, Stood>): Map<string, Stood> {
  const now = standing();
  const had = new Set([...before.values()].map((one) => one.view));
  for (const [key, is] of now) {
    const was = before.get(key);
    if (!was) {
      if (had.has(is.view) && !is.node.dataset.board) comeIn(is.node);
    } else if (was.laid !== is.laid) {
      glide(is.node, was.box);
      is.box = was.box;
    }
  }
  return now;
}

let watching = 0;
let followed = new Map<string, Stood>();

/** Before what a press asks for is drawn: the boards it lays out anew move there. */
export function followBoards(): void {
  cancelAnimationFrame(watching);
  if (still()) return;
  const began = performance.now();
  followed = standing();
  const look = () => {
    followed = follow(followed);
    if (performance.now() - began < WITHIN) watching = requestAnimationFrame(look);
  };
  watching = requestAnimationFrame(look);
}

/** A Matrix's cells. */
const CELLS = '.mx-main .dz-cell, .mx-main .mx-cell';
/** Those on their way to a new size. */
let gliding: HTMLElement[] = [];

/** Takes off the glides under way, so that the boards are where they are laid out. */
function rest() {
  gliding.forEach(gone);
  gliding = [];
  for (const { node } of followed.values())
    if (node.style.transformOrigin || node.hasAttribute('data-fills')) gone(node);
}

/** `act`, which a key asks for, with the boards followed. A zoom measures them: at rest, while the
    glide that follows still starts where they were seen. */
export const moving = (act: () => void) => () => {
  followBoards();
  rest();
  act();
};

const inWindow = (box: DOMRect) =>
  box.width > 0 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight;

const cells = () => [...document.querySelectorAll<HTMLElement>(CELLS)];

/** Each cell that is or was in view goes from where it was seen; one that was not there comes in. */
function glideCells(before: Map<HTMLElement, DOMRect>) {
  const seen = cells()
    .map((cell) => ({ cell, from: before.get(cell), to: cell.getBoundingClientRect() }))
    .filter(({ from, to }) => inWindow(to) || (from && inWindow(from)));
  for (const { cell, from } of seen)
    if (from) glide(cell, from);
    else comeIn(cell);
  gliding = seen.map(({ cell }) => cell);
}

/** `act`, which a button or key asks for, gives a Matrix's cells another size: they go there from where
    they are seen. A pinch changes the size itself, and stays under the fingers. */
export const movingCells = (act: () => void) => () => {
  if (still()) return act();
  const before = new Map(cells().map((cell) => [cell, cell.getBoundingClientRect()]));
  // A zoom measures the cells: at rest.
  rest();
  act();
  // Drawn and laid out by the next frame, and not yet painted.
  requestAnimationFrame(() => glideCells(before));
};

/** The fingers, the wheel and the window take over: nothing is under way or followed. */
function direct() {
  cancelAnimationFrame(watching);
  rest();
  followed = new Map();
}

addEventListener('click', followBoards, { capture: true });
for (const type of ['wheel', 'gesturestart', 'resize'])
  addEventListener(type, direct, { capture: true, passive: true });

const firstBoard = (view: Element) =>
  [...view.querySelectorAll<HTMLElement>(PAGES)].find(
    (node) => node.getBoundingClientRect().width > 0 && !node.closest('.dz-unseen'),
  );

/** One view or stage gives way to another in the same place: its board grows or shrinks from the
    one that stood there. */
export function growFrom(old: Element, next: Element): void {
  const [from, to] = [firstBoard(old), firstBoard(next)];
  if (from && to && !still()) glide(to, from.getBoundingClientRect());
}
