/* One view takes another's place (Held.tsx). The two slide as pages of a pager, or the new one fades
   in over the old, which stands whole under it. What both have (the bars, the side panels) does not slide: it goes from its box in
   the old one to its box in the new. The views move by `translate` and `opacity` alone, which run on
   while the new view is still busy. */
import { growFrom } from './boardMoves.js';
import { onView } from './drawn.js';
import { atOnce, EASE, seconds } from './motion.js';
import { travel } from './travel.js';

/** The surfaces around the stage, in each view that has one. */
const PARTS = [
  '.rv-path, .chrome-lead, .chrome > .brand',
  '.rv-bar, .chrome-tools',
  '.rv-dock',
  '.dz-rail, .mx-panel',
  '.rv-comments, .ck-detail',
];

export interface Swap {
  /** Once the old view stands beside the new. */
  start: () => void;
  /** Ends it where it is. */
  stop: () => void;
  whenOver: (over: () => void) => void;
}

const shown = (view: Element, selector: string) =>
  [...view.querySelectorAll<HTMLElement>(selector)].find((node) => node.getBoundingClientRect().width > 0);

interface Shared {
  from: HTMLElement;
  to: HTMLElement;
  box: DOMRect;
}

function shared(old: Element, next: Element, selector: string): Shared | undefined {
  const from = shown(old, selector);
  const to = shown(next, selector);
  return from && to && { from, to, box: from.getBoundingClientRect() };
}

const there = <T>(one: T | undefined): one is T => one !== undefined;

/** The colour behind a view, which the page takes from the stage in it. */
export function pageColour(view: Element): string {
  const stage = onView(view, '.dz-stage, .rv-stage, .mx-grid')[0];
  const colour = stage ? getComputedStyle(stage).backgroundColor : '';
  return colour && colour !== 'rgba(0, 0, 0, 0)' ? colour : 'var(--color-bg)';
}

/** All of a view that is not shared, in as few pieces as there are. */
function pieces(node: Element, kept: readonly HTMLElement[]): HTMLElement[] {
  if (!(node instanceof HTMLElement) || kept.includes(node)) return [];
  const whole = getComputedStyle(node).display !== 'contents' && !kept.some((one) => node.contains(one));
  return whole ? [node] : [...node.children].flatMap((child) => pieces(child, kept));
}

const easing = `cubic-bezier(${EASE.join(', ')})`;

/** The two pages, side by side, one window's width along. */
function slide(old: HTMLElement, next: HTMLElement, moved: readonly HTMLElement[], way: number, duration: number) {
  const timing = { duration, easing, fill: 'both' } as const;
  const comes = [{ translate: `${way * 100}vw 0` }, { translate: '0 0' }];
  return [
    old.animate([{ translate: '0 0' }, { translate: `${way * -100}vw 0` }], timing),
    next.animate(comes, { ...timing, pseudoElement: '::before' }),
    ...moved.map((piece) => piece.animate(comes, timing)),
  ];
}

/** Read with both views on the page. `way` is 1 to a view at the right, -1 to one at the left. */
export function glide(old: HTMLElement, next: HTMLElement, way: number): Swap | undefined {
  if (atOnce()) return undefined;
  const both = PARTS.map((part) => shared(old, next, part)).filter(there);
  const marks = [...next.querySelectorAll<HTMLElement>('.mv-mark')]
    .map((mark) => shared(old, next, `.mv-mark[data-mark='${mark.dataset.mark}']`))
    .filter(there);
  const stay = both.map((one) => one.to);
  const moved = pieces(next, stay);
  const colours = [pageColour(old), pageColour(next)] as const;
  // A page's width in the time the panels take would be a jump.
  const duration = way ? 2 * seconds('short') : seconds('move');
  let running: Animation[] = [];
  let over: (() => void) | undefined;
  // A view that was kept starts what it holds again when it is shown: its last move is not played twice.
  let ended = false;

  const clear = () => {
    ended = true;
    for (const one of running) one.cancel();
    running = [];
    for (const { from } of both) from.style.removeProperty('visibility');
    old.style.removeProperty('background');
    next.classList.remove('is-in');
    next.style.removeProperty('--page');
  };
  return {
    start: () => {
      if (ended || running.length > 0) return;
      for (const { from } of both) from.style.visibility = 'hidden';
      old.style.background = colours[0];
      next.style.setProperty('--page', colours[1]);
      next.classList.add('is-in');
      if (way) {
        running = slide(old, next, moved, way, duration * 1000);
      } else {
        const timing = { duration: duration * 1000, easing };
        const stands = old.animate({ opacity: [1, 1] }, timing);
        running = [stands, ...moved.map((piece) => piece.animate({ opacity: [0, 1] }, timing))];
      }
      for (const { to, box } of [...both, ...marks]) travel(to, box, { duration, ease: EASE });
      if (!way) growFrom(old, next);
      void running[0]?.finished.then(
        () => {
          over?.();
          clear();
        },
        () => {},
      );
    },
    stop: () => {
      if (running.length === 0) return;
      over?.();
      clear();
    },
    whenOver: (done) => (over = done),
  };
}
