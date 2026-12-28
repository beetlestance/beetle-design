/* What moves (styles/motion.css). `moved` runs a change as one view transition: the whole page is
   captured and named parts of it (motionParts.ts) glide, or fade through where they say something
   else, on one clock. A change whose new view cannot be drawn in time just switches. `useLeaving`
   lets what closes fade out. Nothing moves with reduced motion. */
import { useLayoutEffect, type RefObject } from 'react';
import { hold, release } from './motionHold.js';
import { compare, name, pending, unanswered, unname } from './motionParts.js';

/** The longest the page holds still for the change to be drawn, in ms; then it just switches. */
const CAP = 100;
const CHOSEN = ['aria-selected', 'aria-pressed', 'aria-current', 'aria-expanded'];
const PRESSABLE = 'button, a[href], input, select, summary, [role="button"], [role="tab"]';

const still = () => !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;

/** What is drawn over the page and is not one of its parts: a move would pass under or over it. */
const covered = () => document.querySelector('.dialog-scrim:not(.is-leaving), .guide') !== null;

/** A browser without `:active-view-transition` would cross-fade the whole page, so it only switches. */
const canMove = () =>
  !still() && 'startViewTransition' in document && CSS.supports('selector(:active-view-transition)') && !covered();

/** What is chosen on the page, and the place among the states: it differs once a change is drawn. */
function drawn(): unknown[] {
  const chosen = document.querySelectorAll(CHOSEN.map((name) => `[${name}="true"]`).join());
  return [...chosen, document.querySelector('.st-steps .pos')?.textContent];
}

const differs = (a: unknown[], b: unknown[]) => a.length !== b.length || a.some((x, i) => x !== b[i]);

/** Makes the change and settles once the page shows it: false where it has not within the cap. */
function untilDrawn(change: () => void): Promise<boolean> {
  return new Promise((resolve) => {
    const before = drawn();
    const ready = () => differs(before, drawn()) && !pending();
    let queued = false;
    const settle = (done: boolean) => {
      observer.disconnect();
      clearTimeout(timer);
      resolve(done);
    };
    // A task later, so that what the change's own effects draw is there too.
    const check = () => {
      if (queued || !ready()) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        if (ready()) settle(true);
      });
    };
    const observer = new MutationObserver(check);
    const attributeFilter = [...CHOSEN, 'data-pending'];
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter });
    // Pictures say they are in by an event alone.
    const timer = setTimeout(() => settle(ready()), CAP);
    change();
    check();
  });
}

/** Holds the move at its start, the old page showing, until what is on screen has drawn what it was
    asked and a new view has done what it does as it first comes there: either would otherwise change
    or stall the move half way. A frame that does not answer in time ends it: the page just switches. */
function startTogether(transition: ViewTransition) {
  const parts = document.getAnimations().filter((a) => {
    const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement;
    return pseudo?.startsWith('::view-transition');
  });
  for (const part of parts) part.pause();
  release();
  const asked = performance.now();
  const start = () => {
    if (!unanswered()) parts.forEach((part) => part.play());
    else if (performance.now() - asked < CAP) requestAnimationFrame(start);
    else transition.skipTransition();
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(start)));
}

/** Ends the move that is running, making its change first where it is still to be made. */
let end: (() => void) | undefined;

/** A captured part takes no press: one on it ends the move and is given to what is there. */
function pressThrough(event: PointerEvent) {
  if (!end || event.button !== 0) return;
  end();
  const under = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(PRESSABLE);
  const pressed = under(event);
  if (!pressed || pressed.contains(event.target as Node)) return;
  addEventListener('pointerup', (up) => under(up) === pressed && pressed.click(), { once: true, capture: true });
}

export function moved(update: () => void): void {
  end?.();
  if (!canMove()) return update();
  let made = false;
  const change = () => {
    if (made) return false;
    made = true;
    update();
    return true;
  };
  const before = name();
  const transition = document.startViewTransition(async () => {
    if (made) return;
    hold();
    const ready = await untilDrawn(change);
    // A later press has started its own move: the names on the page are that one's.
    if (end !== mine) return;
    unname();
    if (ready && !covered()) compare(before, name());
    else transition.skipTransition();
  });
  const mine = () => {
    change();
    transition.skipTransition();
  };
  end = mine;
  addEventListener('pointerdown', pressThrough, true);
  // A move that is skipped rejects here, and the change is made all the same.
  transition.ready.then(
    () => startTogether(transition),
    () => release(),
  );
  void transition.finished.finally(() => {
    if (end !== mine) return;
    end = undefined;
    unname();
    removeEventListener('pointerdown', pressThrough, true);
  });
}

/** A copy of what was closed, over the page, fading out. It takes no press and says nothing. */
function fadeOut(copy: HTMLElement, scrolled: number) {
  copy.classList.add('is-leaving');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('id');
  // A card out of the top layer, and no frame that would load again.
  if (copy.hasAttribute('popover')) copy.removeAttribute('popover');
  for (const frame of copy.querySelectorAll('iframe')) frame.remove();
  document.body.append(copy);
  copy.scrollTop = scrolled;
  // The build writes `100ms` as `.1s`.
  const speed = getComputedStyle(copy).getPropertyValue('--motion-fast').trim();
  const duration = parseFloat(speed) * (speed.endsWith('ms') ? 1 : 1000);
  const fade = copy.animate({ opacity: 0 }, { duration, easing: 'ease-out', fill: 'forwards' });
  void fade.finished.finally(() => copy.remove());
}

/** As the component that draws `ref` goes, what it drew fades out. */
export function useLeaving(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(
    () => () => {
      const node = ref.current;
      if (!node || still()) return;
      const copy = node.cloneNode(true) as HTMLElement;
      const scrolled = node.scrollTop;
      // Effects also run again with the node left where it is.
      queueMicrotask(() => {
        if (!node.isConnected) fadeOut(copy, scrolled);
      });
    },
    [ref],
  );
}

/** Show labels was turned on: the strip comes out, this once, not on every bar drawn later. */
export function labelsOpening(): void {
  const root = document.documentElement;
  root.dataset.opening = 'labels';
  setTimeout(() => delete root.dataset.opening, 400);
}
