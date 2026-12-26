import { useEffect, useRef } from 'react';
import type { Pinched } from '../../../frame/pinch-protocol.js';
import { wheelDelta } from './zoom.js';

/** Safari's pinch: not in the DOM typings. `scale` is relative to the gesture's start. */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface PinchHandlers {
  /** A trackpad pinch in Chrome, Firefox and Edge, or Ctrl/⌘ + wheel: the delta in pixels,
      negative to zoom in. */
  onWheel: (delta: number, at: Point, target: Element) => void;
  /** Safari: a pinch starts, then its scale since the start changes. */
  onGestureStart: (at: Point, target: Element) => void;
  onGesture: (scale: number, target: Element) => void;
}

const targetOf = (event: Event): Element | null => (event.target instanceof Element ? event.target : null);

/** A pinch a live frame told of, sent on from the frame's element with the pointer in the viewer's
    pixels. */
const RELAYED = 'bd-pinch';

const inside = (v: number, size: number) => Math.max(0, Math.min(size, v));

export function relayPinch(frame: HTMLElement, pinched: Pinched): void {
  const rect = frame.getBoundingClientRect();
  // The frame is drawn scaled: its own pixels are this much of the viewer's.
  const scale = frame.offsetWidth > 0 ? rect.width / frame.offsetWidth : 1;
  const x = rect.left + inside(pinched.x, frame.offsetWidth) * scale;
  const y = rect.top + inside(pinched.y, frame.offsetHeight) * scale;
  frame.dispatchEvent(new CustomEvent(RELAYED, { bubbles: true, detail: { ...pinched, x, y } }));
}

function relayed(event: Event, handlers: PinchHandlers): void {
  const target = targetOf(event);
  if (!target) return;
  const pinched = (event as CustomEvent<Pinched>).detail;
  const at = { x: pinched.x, y: pinched.y };
  if (pinched.type === 'wheel') handlers.onWheel(wheelDelta(pinched.delta, pinched.mode), at, target);
  else if (pinched.start) handlers.onGestureStart(at, target);
  else handlers.onGesture(pinched.scale, target);
}

/** While a screen with boards is up, a pinch zooms what it chooses and never the page: every Ctrl/⌘
    wheel event and Safari gesture event in the document is cancelled, over bars, panels and dialogs
    too, and a live frame's own are told to it (`relayPinch`). The listeners are not passive, which
    React's `onWheel` cannot do. A plain two-finger scroll is left alone, so it pans. */
export function usePinch(element: HTMLElement | null, handlers: PinchHandlers): void {
  const current = useRef(handlers);
  useEffect(() => {
    current.current = handlers;
  });
  useEffect(() => {
    if (!element) return;
    const at = element.ownerDocument;
    const options = { passive: false } as const;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const target = targetOf(event);
      if (target)
        current.current.onWheel(
          wheelDelta(event.deltaY, event.deltaMode),
          { x: event.clientX, y: event.clientY },
          target,
        );
    };
    const onStart = (event: Event) => {
      event.preventDefault();
      const g = event as GestureEvent;
      const target = targetOf(event);
      if (target) current.current.onGestureStart({ x: g.clientX, y: g.clientY }, target);
    };
    const onChange = (event: Event) => {
      event.preventDefault();
      const target = targetOf(event);
      if (target) current.current.onGesture((event as GestureEvent).scale, target);
    };
    const onEnd = (event: Event) => event.preventDefault();
    const onRelayed = (event: Event) => relayed(event, current.current);
    at.addEventListener('wheel', onWheel, options);
    at.addEventListener('gesturestart', onStart, options);
    at.addEventListener('gesturechange', onChange, options);
    at.addEventListener('gestureend', onEnd, options);
    at.addEventListener(RELAYED, onRelayed);
    return () => {
      at.removeEventListener('wheel', onWheel);
      at.removeEventListener('gesturestart', onStart);
      at.removeEventListener('gesturechange', onChange);
      at.removeEventListener('gestureend', onEnd);
      at.removeEventListener(RELAYED, onRelayed);
    };
  }, [element]);
}
