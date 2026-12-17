import { useEffect, useRef } from 'react';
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

/** Pinch on `element` zooms what the screen chooses, never the page: every Ctrl/⌘ wheel event and
    every Safari gesture event inside it is cancelled. The listeners are not passive, which React's
    `onWheel` cannot do. A plain two-finger scroll is left alone, so it pans. */
export function usePinch(element: HTMLElement | null, handlers: PinchHandlers): void {
  const current = useRef(handlers);
  useEffect(() => {
    current.current = handlers;
  });
  useEffect(() => {
    if (!element) return;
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
    element.addEventListener('wheel', onWheel, options);
    element.addEventListener('gesturestart', onStart, options);
    element.addEventListener('gesturechange', onChange, options);
    element.addEventListener('gestureend', onEnd, options);
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('gesturestart', onStart);
      element.removeEventListener('gesturechange', onChange);
      element.removeEventListener('gestureend', onEnd);
    };
  }, [element]);
}
