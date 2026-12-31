/* The frame's part of a pinch (pinch-protocol.ts). */
import { browsersGesture, browsersWheel, type Pinched, type PinchToFrame } from './pinch-protocol.js';
import type { FromFrame } from './protocol.js';
import { pressAt } from './press-at.js';

/** Safari's pinch: not in the DOM typings. */
type GestureEvent = Event & Pick<MouseEvent, 'clientX' | 'clientY' | 'screenX' | 'screenY'> & { scale: number };

/** The browser has magnified the viewer's page (pinch-protocol.ts). */
let magnified = false;

/** What the viewer says of a pinch. A click it took is made here, with the release Inspect hears. */
export function ofPinch(message: PinchToFrame, page: { key: number } | undefined, say: (reply: FromFrame) => void) {
  if (message.type === 'pan') {
    const { dx, dy } = pan(message);
    if (page && (dx || dy)) say({ bd: 1, type: 'unscrolled', key: page.key, dx, dy });
    return;
  }
  if (message.type === 'magnified') magnified = message.on;
  else
    pressAt(message.x, message.y, (under) =>
      under.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 })),
    );
}

/** A pinch over the page must not zoom the browser: it is cancelled here and told to the viewer,
    which zooms the board. A pinch out of a magnified page and a plain two-finger scroll are left
    alone. */
export function pinches(say: (message: Pinched) => void) {
  // Not passive, or the event could not be cancelled.
  const options = { capture: true, passive: false } as const;
  const left = browsersWheel(() => magnified);
  window.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (left(event)) return;
      event.preventDefault();
      const { deltaY: delta, deltaMode: mode, clientX: x, clientY: y } = event;
      say({ bd: 1, type: 'wheel', delta, mode, x, y });
    },
    options,
  );
  const theirs = browsersGesture(() => magnified);
  const gesture = (event: Event) => {
    if (theirs(event as GestureEvent)) return;
    const { scale, clientX: x, clientY: y } = event as GestureEvent;
    const start = event.type === 'gesturestart';
    // Which way a gesture goes is not known at its start.
    if (!(start && magnified)) event.preventDefault();
    say({ bd: 1, type: 'gesture', start, scale, x, y });
  };
  document.addEventListener('gesturestart', gesture, options);
  document.addEventListener('gesturechange', gesture, options);
  document.addEventListener('gestureend', (event) => theirs(event as GestureEvent) || event.preventDefault(), options);
}

/** Scroll from the innermost scroll box out to the page. Return unused movement to the stage. */
function pan({ x, y, dx, dy }: Extract<PinchToFrame, { type: 'pan' }>) {
  for (let el = document.elementFromPoint(x, y); el && (dx || dy); el = el.parentElement) {
    const style = getComputedStyle(el);
    const page = el === document.scrollingElement;
    const left = scrollable(style.overflowX, page) ? dx : 0;
    const top = scrollable(style.overflowY, page) ? dy : 0;
    if (!left && !top) continue;
    const before = { x: el.scrollLeft, y: el.scrollTop };
    el.scrollBy({ left, top, behavior: 'instant' });
    dx = remaining(dx, el.scrollLeft - before.x);
    dy = remaining(dy, el.scrollTop - before.y);
  }
  return { dx, dy };
}

const scrollable = (overflow: string, page: boolean) =>
  overflow === 'auto' || overflow === 'scroll' || (page && overflow === 'visible');

/** Rounding a fractional pixel must never move the stage backwards. */
const remaining = (delta: number, used: number) => Math.sign(delta) * Math.max(0, Math.abs(delta) - Math.abs(used));
