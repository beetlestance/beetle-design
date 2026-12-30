/* The frame's part of a pinch (pinch-protocol.ts). */
import { browsersGesture, browsersWheel, movedOn, type Pinched, type PinchToFrame } from './pinch-protocol.js';
import { pressAt } from './press-at.js';

/** Safari's pinch: not in the DOM typings. */
type GestureEvent = Event & Pick<MouseEvent, 'clientX' | 'clientY' | 'screenX' | 'screenY'> & { scale: number };

/** The browser has magnified the viewer's page (pinch-protocol.ts). */
let magnified = false;

/** What the viewer says of a pinch. A click it took is made here, with the release Inspect hears. */
export function ofPinch(message: PinchToFrame) {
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
  const options = { passive: false } as const;
  const left = browsersWheel(() => magnified);
  const hand = movedOn(({ clientX: x, clientY: y }) => say({ bd: 1, type: 'freed', x, y }));
  window.addEventListener('pointermove', hand.moved, { capture: true, passive: true });
  window.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (left(event)) return;
      event.preventDefault();
      const { deltaY: delta, deltaMode: mode, clientX: x, clientY: y } = event;
      hand.pinched(event);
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
    hand.pinched(event as GestureEvent);
    say({ bd: 1, type: 'gesture', start, scale, x, y });
  };
  document.addEventListener('gesturestart', gesture, options);
  document.addEventListener('gesturechange', gesture, options);
  document.addEventListener('gestureend', (event) => theirs(event as GestureEvent) || event.preventDefault(), options);
}
