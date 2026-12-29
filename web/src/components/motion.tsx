/* What moves, with the `animate` of the Motion library. What is chosen has a mark that slides
   (`Mark`), what opens and closes comes and goes (`useComeAndGo`), the board glides to the room a
   panel leaves it (`useBoardGlide`), and the bars and panels two views share go from their boxes in
   one to their boxes in the other (glide.ts). A view's own content is only ever replaced by what has
   drawn (Held.tsx). A shortcut switches at once, and nothing moves with reduced motion. */
import { animate } from 'motion/mini';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { travel } from './travel.js';

/** A time of the design's tokens, in seconds. The build writes `100ms` as `.1s`. */
export function seconds(token: 'fast' | 'short' | 'move'): number {
  const said = getComputedStyle(document.documentElement).getPropertyValue(`--motion-${token}`).trim();
  return (parseFloat(said) || 0) / (said.endsWith('ms') ? 1000 : 1);
}

/** `--motion-ease`. */
export const EASE = [0.2, 0, 0, 1] as const;

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false;

/* The last thing done was a shortcut: what it changes, changes at once. */
let snapped = false;
export const snap = () => void (snapped = true);
for (const press of ['pointerdown', 'keydown'] as const)
  addEventListener(press, () => void (snapped = false), { capture: true });

/** Whether nothing is to move: a shortcut, or reduced motion. */
export const atOnce = () => snapped || still();

/** How long after a press what it asked for may still be drawn. */
const WITHIN = 600;

/* A press on a choice: its mark slides from where the marks stood. One that moves for another
   reason is just there. */
let markedAt = -Infinity;
const pressed = new Map<string, DOMRect>();
addEventListener(
  'click',
  (event) => {
    if (!(event.target as Element).closest?.('.has-mark, .pt-tab')) return;
    markedAt = performance.now();
    pressed.clear();
    for (const mark of document.querySelectorAll<HTMLElement>('.mv-mark'))
      if (!mark.closest('[inert]')) pressed.set(mark.dataset.mark as string, mark.getBoundingClientRect());
  },
  { capture: true },
);

/** Behind the words of what is chosen (styles/motion.css). Marks of one `id` are one mark, which
    slides to wherever it stands next. */
export function Mark({ id, line }: { id: string; line?: boolean }) {
  const mark = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = mark.current;
    const from = pressed.get(id);
    // One drawn under an old view takes its place with the view.
    if (!node || !from || atOnce() || performance.now() - markedAt > WITHIN || node.closest('[inert]')) return;
    travel(node, from, { duration: seconds('short'), ease: EASE });
  }, [id]);
  return <span ref={mark} className={line ? 'mv-mark is-line' : 'mv-mark'} data-mark={id} aria-hidden="true" />;
}

/* A press that opens or closes a panel, and where the board stood. The view is drawn a task or two
   later. */
let shiftedAt = -Infinity;
let board: DOMRect | undefined;

/** The screenshots of a Review and the Matrix, which start lower or higher with the names and take
    the room a panel leaves. */
export const BOARDS = '.rv-stage > :is(.rv-single, .rv-pair, .dz-fit) > *, .mx-main';

/** The elements of the view on show, each with where it stands. */
export const placesOf = (which: string) =>
  [...document.querySelectorAll<HTMLElement>(which)]
    .filter((one) => !one.closest('[inert], .is-leaving'))
    .map((node) => ({ node, box: node.getBoundingClientRect() }));

const stopped = (node: Element) => node.getAnimations().forEach((one) => one.cancel());

/** A board from the box it had to the one it has now, by transform alone, as a design's goes
    (`useBoardGlide`). The Matrix only moves: its pictures keep their size. */
export function glideBoard(board: HTMLElement, from: DOMRect): void {
  // Where it is to stand, not where a move under way has it.
  stopped(board);
  const to = board.getBoundingClientRect();
  const off = [from.x - to.x, from.y - to.y, from.width - to.width, from.height - to.height];
  if (!to.width || off.every((d) => Math.abs(d) <= 0.5)) return;
  const size = board.matches('.mx-main') ? '' : ` scale(${from.width / to.width}, ${from.height / to.height})`;
  const start = `translate(${from.x - to.x}px, ${from.y - to.y}px)${size}`;
  board.style.transformOrigin = '0 0';
  void animate(board, { transform: [start, 'none'] }, { duration: seconds('move'), ease: EASE }).then(() => {
    board.style.removeProperty('transform');
    board.style.removeProperty('transform-origin');
  });
}

/** Makes a change that opens or closes a panel, which then moves. `shots` is false where the caller
    moves the screenshots itself. */
export function shift(update: () => void, shots = true): void {
  shiftedAt = performance.now();
  const boards = [...document.querySelectorAll('.dz-fw')];
  board = boards.find((one) => !one.closest('[inert], .is-leaving'))?.getBoundingClientRect();
  const before = shots && !atOnce() ? placesOf(BOARDS) : [];
  update();
  // Laid out anew by the next frame, which is not painted yet.
  if (before.length > 0) requestAnimationFrame(() => before.forEach(({ node, box }) => glideBoard(node, box)));
}

const shifting = () => !atOnce() && performance.now() - shiftedAt < WITHIN;

/** A panel opened or closed by a press: the board goes to its new place and size by transform
    alone, which the page in it is not told of. */
export function useBoardGlide(ref: RefObject<HTMLElement | null>, panels: string): void {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !board || !shifting()) return;
    stopped(node);
    const to = node.getBoundingClientRect();
    const from = `translate(${board.x - to.x}px, ${board.y - to.y}px) scale(${board.width / to.width}, ${board.height / to.height})`;
    node.style.transformOrigin = '0 0';
    void animate(node, { transform: [from, 'none'] }, { duration: seconds('move'), ease: EASE }).then(() => {
      node.style.removeProperty('transform');
      node.style.removeProperty('transform-origin');
    });
  }, [ref, panels]);
}

export type Presence = 'panel' | 'rail' | 'dialog' | 'scrim' | 'card' | 'menu' | 'float';

/** Where each comes from and goes to. */
const AWAY: Record<Presence, string> = {
  panel: 'translateX(16px)',
  rail: 'translateX(-16px)',
  dialog: 'translateY(8px) scale(0.98)',
  scrim: 'none',
  card: 'translateY(4px)',
  menu: 'translateY(-4px) scale(0.98)',
  // Behind the bottom bar, which it stands 8 px above.
  float: 'translateY(calc(100% + 8px))',
};

/** What stands where it is may have a transform of its own, which a move is added to. */
function placed(node: Element) {
  const own = getComputedStyle(node).transform;
  return own === 'none' ? '' : own;
}

/** Where one that was going has got to. */
interface Taken {
  opacity: number;
  transform: string;
}

export function come(node: HTMLElement, kind: Presence, from?: Taken): void {
  if (atOnce()) return;
  const at = placed(node);
  const away = AWAY[kind] === 'none' ? at || 'none' : `${at} ${AWAY[kind]}`.trim();
  const coming = animate(
    node,
    { opacity: [from?.opacity ?? 0, 1], transform: [from?.transform ?? away, at || 'none'] },
    { duration: seconds('move'), ease: EASE },
  );
  // Nothing of the move stays on it, to stand over its own styles.
  void coming.then(() => {
    node.style.removeProperty('opacity');
    node.style.removeProperty('transform');
  });
}

/** A copy of what was closed, over the page, going. It takes no press and says nothing; `whole`
    is what holds it. */
export function go(copy: HTMLElement, kind: Presence, scrolled: number, whole: Element = copy) {
  copy.classList.add('is-leaving');
  copy.dataset.leaving = kind;
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('id');
  // A card out of the top layer, and no frame that would load again.
  if (copy.hasAttribute('popover')) copy.removeAttribute('popover');
  for (const frame of copy.querySelectorAll('iframe')) frame.remove();
  copy.scrollTop = scrolled;
  const at = placed(copy);
  const away = AWAY[kind] === 'none' ? at || 'none' : `${at} ${AWAY[kind]}`.trim();
  const fade = animate(copy, { opacity: 0, transform: away }, { duration: seconds('short'), ease: EASE });
  const remove = () => whole.remove();
  void fade.then(remove, remove);
  // A move of what holds the copy cancels its fade, which then never ends: it is not to stay for that.
  setTimeout(remove, seconds('short') * 1000 + 150);
}

/** Opened again while it was going: the new one goes on from where the old one is. */
function takeUp(kind: Presence): Taken | undefined {
  const leaving = document.querySelector<HTMLElement>(`[data-leaving='${kind}']`);
  if (!leaving) return undefined;
  const { opacity, transform } = getComputedStyle(leaving);
  leaving.remove();
  return { opacity: Number(opacity), transform };
}

/* One taken off in the same draw as another of its kind is put on was swapped, not closed. */
const goings = new Map<Presence, HTMLElement>();
/** Where the last one of the bars above the bottom bar stood: one that takes its place goes on from it. */
let floated: DOMRect | undefined;
const PANELS: readonly Presence[] = ['panel', 'rail'];

function leave(node: HTMLElement, kind: Presence) {
  // Hidden with its view: there is nothing to see go.
  if (node.getClientRects().length === 0) return;
  const moves = !atOnce() && (!PANELS.includes(kind) || shifting());
  const copy = node.cloneNode(true) as HTMLElement;
  const scrolled = node.scrollTop;
  const parent = node.parentElement;
  if (kind === 'float') {
    // It keeps its place on the page, whatever the bar under it does.
    floated = node.getBoundingClientRect();
    const { left, top, width } = floated;
    Object.assign(copy.style, {
      position: 'fixed',
      left: `${left}px`,
      top: `${top}px`,
      bottom: 'auto',
      width: `${width}px`,
    });
  }
  goings.set(kind, node);
  // Effects also run again with the node left where it is.
  queueMicrotask(() => {
    const swapped = goings.get(kind) !== node;
    if (!swapped) goings.delete(kind);
    if (swapped || node.isConnected || !moves) return;
    if (kind === 'float' && !parent?.isConnected) return;
    // In its old parent, where its styles still find it; on the page when that went too.
    (parent?.isConnected ? parent : document.body).append(copy);
    go(copy, kind, scrolled);
  });
}

/* Effects run again on a node that stayed, as a kept view is shown again: it has come already. */
const came = new WeakSet<Element>();

/** `node` is put on the page: it comes, or goes on from the one it takes the place of. */
function arrive(node: HTMLElement, kind: Presence) {
  const swapped = goings.delete(kind);
  // In a view on its way in, it goes with the view.
  const still = came.has(node) || node.closest('.held.is-coming') !== null;
  came.add(node);
  if (still) return;
  if (!swapped) {
    if (!PANELS.includes(kind) || shifting()) come(node, kind, takeUp(kind));
  } else if (kind === 'float' && floated && !atOnce()) travel(node, floated, { duration: seconds('move'), ease: EASE });
}

/** What `ref` draws comes as it is put on the page and goes as it is taken off. A panel moves only
    for a press that opened or closed it (`shift`), not as a view is drawn. */
export function useComeAndGo(ref: RefObject<HTMLElement | null>, kind: Presence, there?: unknown): void {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    arrive(node, kind);
    return () => leave(node, kind);
  }, [ref, kind, there]);
}
