/* The frame's part of a pinch (pinch-protocol.ts). */
import { browsersGesture, browsersWheel, type Pinched } from './pinch-protocol.js';

/** Safari's pinch: not in the DOM typings. */
type GestureEvent = Event & { scale: number; clientX: number; clientY: number };

/** The browser has magnified the viewer's page (pinch-protocol.ts). */
let magnified = false;
export const magnifies = (on: boolean) => void (magnified = on);

/** A pinch over the page must not zoom the browser: it is cancelled here and told to the viewer,
    which zooms the board. A pinch out of a magnified page and a plain two-finger scroll are left
    alone. */
export function pinches(say: (message: Pinched) => void) {
  // Not passive, or the event could not be cancelled.
  const options = { passive: false } as const;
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
