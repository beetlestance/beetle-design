/* What moves, on the Motion library. The mark of what is chosen slides (`Mark`), what opens and
   closes comes and goes (`useComeAndGo`), and the board glides to the room a panel leaves it. Nothing
   else moves: what a view shows is replaced only by what has drawn (features/design/HeldViews.tsx).
   A shortcut switches at once, and nothing moves with reduced motion. */
import { LazyMotion, MotionConfig, useInstantLayoutTransition } from 'motion/react';
import * as m from 'motion/react-m';
import { animate } from 'motion/mini';
import { useLayoutEffect, type ReactNode, type RefObject } from 'react';

/** A time of the design's tokens, in seconds. The build writes `100ms` as `.1s`. */
function seconds(token: 'fast' | 'short' | 'move'): number {
  const said = getComputedStyle(document.documentElement).getPropertyValue(`--motion-${token}`).trim();
  return (parseFloat(said) || 0) / (said.endsWith('ms') ? 1000 : 1);
}

/** `--motion-ease`. */
const EASE = [0.2, 0, 0, 1] as const;

/** Reduced motion: nothing is given to move. */
export const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false;

/* The last thing done was a shortcut: what it changes, changes at once. */
let snapped = false;

/** Says a shortcut is about to make a change. */
export function useSnap(): () => void {
  const instant = useInstantLayoutTransition();
  return () => {
    snapped = true;
    // Not even the one frame a move of no length would take.
    instant();
  };
}
for (const press of ['pointerdown', 'keydown'] as const)
  addEventListener(press, () => void (snapped = false), { capture: true });

/* A press on a choice: its mark slides. One that moves for another reason, as a bar does that took
   a new width, is just there. */
let markedAt = -Infinity;
addEventListener(
  'click',
  (event) => {
    if ((event.target as Element).closest?.('.has-mark, .pt-tab')) markedAt = performance.now();
  },
  { capture: true },
);
const marking = () => performance.now() - markedAt < WITHIN;

/** How long after a press what it asked for may still be drawn. */
const WITHIN = 600;

export const timing = (token: 'short' | 'move') => ({
  duration: snapped ? 0 : seconds(token),
  ease: EASE,
});

/** The layout features are a chunk of their own, asked for at once: until then nothing slides. */
const features = () => import('./motionFeatures.js').then((module) => module.features);

export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

/** Behind the words of what is chosen (styles/motion.css). Marks of one `id` are one mark, which
    slides to wherever it stands next. */
export function Mark({ id, line }: { id: string; line?: boolean }) {
  return (
    <m.span
      className={line ? 'mv-mark is-line' : 'mv-mark'}
      aria-hidden="true"
      {...(still() ? {} : { layoutId: id })}
      transition={{ layout: marking() ? timing('short') : { duration: 0 } }}
      style={line ? {} : { borderRadius: 999 }}
    />
  );
}

/* A press that opens or closes a panel. The view is drawn a task or two later. */
let shiftedAt = -Infinity;

/** Makes a change that opens or closes a panel, which then moves. */
export function shift(update: () => void): void {
  shiftedAt = performance.now();
  update();
}

export const shifting = () => !snapped && performance.now() - shiftedAt < WITHIN;

export type Presence = 'panel' | 'rail' | 'dialog' | 'scrim' | 'card' | 'menu';

/** Where each comes from and goes to. */
const AWAY: Record<Presence, string> = {
  panel: 'translateX(16px)',
  rail: 'translateX(-16px)',
  dialog: 'translateY(8px) scale(0.98)',
  scrim: 'none',
  card: 'translateY(4px)',
  menu: 'translateY(-4px) scale(0.98)',
};

/** What stands where it is may have a transform of its own, which a move is added to. */
function placed(node: Element) {
  const own = getComputedStyle(node).transform;
  return own === 'none' ? '' : own;
}

export function come(node: HTMLElement, kind: Presence, from = 0): void {
  if (still() || snapped) return;
  const at = placed(node);
  const away = AWAY[kind] === 'none' ? at || 'none' : `${at} ${AWAY[kind]}`.trim();
  const coming = animate(
    node,
    { opacity: [from, 1], transform: [from ? at || 'none' : away, at || 'none'] },
    { duration: seconds('move'), ease: EASE },
  );
  // Nothing of the move stays on it, to stand over its own styles.
  void coming.then(() => {
    node.style.removeProperty('opacity');
    node.style.removeProperty('transform');
  });
}

/** A copy of what was closed, over the page, going. It takes no press and says nothing. */
function go(copy: HTMLElement, kind: Presence, scrolled: number) {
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
  void fade.then(() => copy.remove());
}

/** Opened again while it was going: the new one goes on from where the old one is. */
function takeUp(kind: Presence): number {
  const leaving = document.querySelector<HTMLElement>(`[data-leaving='${kind}']`);
  if (!leaving) return 0;
  const from = Number(getComputedStyle(leaving).opacity);
  leaving.remove();
  return from;
}

/* One taken off in the same draw as another of its kind is put on was swapped, not closed. */
const goings = new Map<Presence, HTMLElement>();
const PANELS: readonly Presence[] = ['panel', 'rail'];

function leave(node: HTMLElement, kind: Presence) {
  const moves = !still() && !snapped && (!PANELS.includes(kind) || shifting());
  const copy = node.cloneNode(true) as HTMLElement;
  const scrolled = node.scrollTop;
  const parent = node.parentElement;
  goings.set(kind, node);
  // Effects also run again with the node left where it is.
  queueMicrotask(() => {
    const swapped = goings.get(kind) !== node;
    if (!swapped) goings.delete(kind);
    if (swapped || node.isConnected || !moves) return;
    // In its old parent, where its styles still find it; on the page when that went too.
    (parent?.isConnected ? parent : document.body).append(copy);
    go(copy, kind, scrolled);
  });
}

/** What `ref` draws comes as it is put on the page and goes as it is taken off. A panel moves only
    for a press that opened or closed it (`shift`), not as a view is drawn. */
export function useComeAndGo(ref: RefObject<HTMLElement | null>, kind: Presence, there?: unknown): void {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const swapped = goings.delete(kind);
    if (!swapped && (!PANELS.includes(kind) || shifting())) come(node, kind, takeUp(kind));
    return () => leave(node, kind);
  }, [ref, kind, there]);
}

/** Show labels was turned on: the strip comes out, this once, not on every bar drawn later. */
export function labelsOpening(): void {
  const root = document.documentElement;
  root.dataset.opening = 'labels';
  setTimeout(() => delete root.dataset.opening, 400);
}
