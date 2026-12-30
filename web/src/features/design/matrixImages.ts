import { useLayoutEffect, useState } from 'react';
import { expect, seen } from '../../components/pictures.js';
import { workers } from './workers.js';
import { sized } from './preview.js';
import type { Viewport } from './matrixSize.js';
import type { Frame } from '../review/useViewPrefs.js';

/** Far past any distance on a screen: a cell in view comes before every cell out of it. */
const OUT_OF_VIEW = 1e7;

/** How far past the view a cell is loaded, as a share of its height: it is there before it is scrolled to. */
const AHEAD = 0.75;

/** The smaller, the sooner: the cells in view first, the middle of the grid before its edges. */
function orderOf(view: DOMRect, cell: DOMRect, direction: number): number {
  const ahead = view.height * AHEAD;
  const seen =
    cell.bottom > view.top - ahead &&
    cell.top < view.bottom + ahead &&
    cell.right > view.left &&
    cell.left < view.right;
  const x = cell.left + cell.width / 2 - (view.left + view.width / 2);
  const y = cell.top + cell.height / 2 - (view.top + view.height / 2);
  return (seen ? 0 : OUT_OF_VIEW) + Math.hypot(x, y - direction * view.height * 0.25);
}

/** Faster than this the grid is passing by, and nothing new is drawn for it. */
const FLING = 2500;
/** Long enough that one notch of a wheel is not a fling. */
const OVER_MS = 100;

/** Tells a fling from the scroll positions it is given. */
function scrollSpeed() {
  let direction = 0;
  let at: { top: number; left: number } | undefined;
  let moves: { when: number; by: number }[] = [];
  const recent = () => {
    const since = performance.now() - OVER_MS;
    moves = moves.filter((move) => move.when > since);
    return moves.reduce((sum, move) => sum + move.by, 0);
  };
  return {
    moved: ({ scrollTop: top, scrollLeft: left }: HTMLElement) => {
      if (at && top !== at.top) direction = Math.sign(top - at.top);
      const by = at ? Math.hypot(top - at.top, left - at.left) : 0;
      at = { top, left };
      moves.push({ when: performance.now(), by });
    },
    direction: () => (recent() > 0 ? direction : 0),
    fast: () => recent() > (FLING * OVER_MS) / 1000 && moves.length > 1,
  };
}

type Picture = { src: string; viewport: Viewport; frame: Frame | undefined };
const atOnce = workers() === 1 ? 2 : 8;

/** For the size the cell is laid out at, not one it is on its way from (components/boardMoves.ts). */
function source(cell: HTMLElement, { src, viewport, frame }: Picture) {
  const box = { width: cell.offsetWidth, height: cell.offsetHeight };
  const fit = frame === 'crop' ? Math.max : Math.min;
  const width = fit(box.width, (box.height * viewport.width) / viewport.height);
  return sized(src, width, viewport.width);
}

const current = (image: HTMLImageElement, src: string) => !image.complete || image.getAttribute('src') === src;
function queue() {
  const cells = new Map<HTMLImageElement, Picture>();
  const speed = scrollSpeed();
  let grid: HTMLElement | null = null;
  let resize: ResizeObserver | undefined;
  let pending = 0;
  function update() {
    pending = 0;
    if (!grid) return;
    const view = grid.getBoundingClientRect();
    const direction = speed.direction();
    const visible = [...cells].map(([image, picture]) => {
      const box = image.parentElement!.getBoundingClientRect();
      return { image, order: orderOf(view, box, direction), src: source(image.parentElement!, picture) };
    });
    let available = atOnce;
    for (const { image, order } of visible) {
      if (order >= OUT_OF_VIEW) image.removeAttribute('src');
      else if (!image.complete) available--;
    }
    if (speed.fast()) return;
    for (const { image, order, src } of visible.sort((a, b) => a.order - b.order)) {
      if (order >= OUT_OF_VIEW || available <= 0) break;
      if (current(image, src)) continue;
      expect(image, src);
      image.src = src;
      available--;
    }
  }
  function schedule() {
    if (grid && !pending) pending = requestAnimationFrame(update);
  }
  function watch(image: HTMLImageElement, picture: Picture) {
    const cell = image.parentElement!;
    cells.set(image, picture);
    resize?.observe(cell);
    // One shown before is asked for at once, so that coming back to it never passes through empty.
    const src = source(cell, picture);
    if (seen(src)) {
      expect(image, src);
      image.src = src;
    }
    schedule();
    return () => {
      cells.delete(image);
      resize?.unobserve(cell);
      schedule();
    };
  }
  function attach(root: HTMLElement) {
    grid = root;
    let stopped: ReturnType<typeof setTimeout>;
    const scroll = () => {
      speed.moved(root);
      schedule();
      clearTimeout(stopped);
      stopped = setTimeout(schedule, 120);
    };
    resize = new ResizeObserver(schedule);
    resize.observe(root);
    for (const image of cells.keys()) resize.observe(image.parentElement!);
    root.addEventListener('scroll', scroll, { passive: true });
    schedule();
    return () => {
      root.removeEventListener('scroll', scroll);
      clearTimeout(stopped);
      cancelAnimationFrame(pending);
      pending = 0;
      resize?.disconnect();
      resize = undefined;
      grid = null;
    };
  }
  return { watch, finished: schedule, attach };
}

export type MatrixImages = ReturnType<typeof queue>;
export function useMatrixImages(root: HTMLElement | null) {
  const [images] = useState(queue);
  useLayoutEffect(() => (root ? images.attach(root) : undefined), [images, root]);
  return images;
}
