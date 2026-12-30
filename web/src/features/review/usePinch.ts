import { createContext, useContext, useEffect, useRef } from 'react';
import { browsersGesture, browsersWheel, movedOn, type Pinched } from '../../../frame/pinch-protocol.js';
import { pinchShield } from './pinchShield.js';
import { wheelDelta } from './zoom.js';

/** Safari's pinch: not in the DOM typings. `scale` is relative to the gesture's start. */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
  screenX: number;
  screenY: number;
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
  /** The pointer moves on after a pinch. */
  onFreed?: () => void;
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

function relayed(event: Event, at: Point, handlers: PinchHandlers): void {
  const target = targetOf(event);
  if (!target) return;
  const pinched = (event as CustomEvent<Pinched>).detail;
  if (pinched.type === 'freed') handlers.onFreed?.();
  else if (pinched.type === 'wheel') handlers.onWheel(wheelDelta(pinched.delta, pinched.mode), at, target);
  else if (pinched.start) handlers.onGestureStart(at, target);
  else handlers.onGesture(pinched.scale, target);
}

/** What the workbench's one set of listeners (PinchGuard.tsx) acts for. */
export interface Guard {
  /** What a pinch over the boards of the screen on view zooms. */
  zooms: PinchHandlers | undefined;
  /** Something on the page that keeps the browser's own zoom, such as sign-in. */
  released: number;
}

export const PinchContext = createContext<Guard | null>(null);

/** The browser's own pinch has magnified the page, which only a pinch out can undo. */
export const magnified = () => (window.visualViewport?.scale ?? 1) > 1.01;

/** Cancels every Ctrl/⌘ wheel event and Safari gesture event in the document, over bars, panels and
    dialogs too, so none zooms the browser page; a live frame's own are told to it (`relayPinch`).
    The listeners are not passive, which React's `onWheel` cannot do. A plain two-finger scroll is
    left alone, so it pans. While the page is magnified, a pinch out is the browser's. */
export function catchPinch(at: Document, guard: Guard): () => void {
  const options = { passive: false } as const;
  /** The event's target, the event cancelled; nothing while the browser's zoom is kept. */
  const taken = (event: Event): Element | null => {
    if (guard.released > 0) return null;
    event.preventDefault();
    return targetOf(event);
  };
  const left = browsersWheel(magnified);
  const hand = movedOn(() => guard.zooms?.onFreed?.());
  const shield = pinchShield(at.documentElement);
  const onWheel = (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    if (left(event)) return;
    const target = taken(event);
    const point = { x: event.clientX, y: event.clientY };
    hand.pinched(event);
    if (target) guard.zooms?.onWheel(wheelDelta(event.deltaY, event.deltaMode), point, target);
  };
  const theirs = browsersGesture(magnified);
  const onStart = (event: Event) => {
    const g = event as GestureEvent;
    theirs(g);
    hand.pinched(g);
    // Which way a gesture goes is not known at its start.
    const target = magnified() ? targetOf(event) : taken(event);
    if (target && guard.released === 0) guard.zooms?.onGestureStart({ x: g.clientX, y: g.clientY }, target);
  };
  const onChange = (event: Event) => {
    if (theirs(event as GestureEvent)) return;
    const target = taken(event);
    if (target) guard.zooms?.onGesture((event as GestureEvent).scale, target);
  };
  const onEnd = (event: Event) => void (theirs(event as GestureEvent) || taken(event));
  const onRelayed = (event: Event) => {
    const { type, x, y } = (event as CustomEvent<Pinched>).detail;
    const point = type === 'freed' ? { x, y } : shield.on({ x, y });
    if (type === 'freed') shield.off();
    if (guard.zooms) relayed(event, point, guard.zooms);
  };
  const onMove = (event: PointerEvent) => {
    hand.moved(event);
    if (shield.moved(event)) guard.zooms?.onFreed?.();
  };
  at.addEventListener('wheel', onWheel, options);
  at.addEventListener('gesturestart', onStart, options);
  at.addEventListener('gesturechange', onChange, options);
  at.addEventListener('gestureend', onEnd, options);
  at.addEventListener(RELAYED, onRelayed);
  at.addEventListener('pointermove', onMove, { passive: true });
  at.addEventListener('click', shield.clicked, true);
  return () => {
    shield.off();
    at.removeEventListener('click', shield.clicked, true);
    at.removeEventListener('wheel', onWheel);
    at.removeEventListener('gesturestart', onStart);
    at.removeEventListener('gesturechange', onChange);
    at.removeEventListener('gestureend', onEnd);
    at.removeEventListener(RELAYED, onRelayed);
    at.removeEventListener('pointermove', onMove);
  };
}

/** Says what a pinch zooms while this screen is up. Keeping the page from zooming is not a screen's
    to do: PinchGuard does it for every workbench view. */
export function usePinch(handlers: PinchHandlers): void {
  const guard = useContext(PinchContext);
  const current = useRef(handlers);
  useEffect(() => {
    current.current = handlers;
  });
  useEffect(() => {
    if (!guard) return undefined;
    const mine: PinchHandlers = {
      onWheel: (...args) => current.current.onWheel(...args),
      onGestureStart: (...args) => current.current.onGestureStart(...args),
      onGesture: (...args) => current.current.onGesture(...args),
      onFreed: () => current.current.onFreed?.(),
    };
    guard.zooms = mine;
    return () => {
      if (guard.zooms === mine) guard.zooms = undefined;
    };
  }, [guard]);
}

/** While the caller is on the page, a pinch is the browser's again. */
export function useBrowserZoom(): void {
  const guard = useContext(PinchContext);
  useEffect(() => {
    if (!guard) return undefined;
    guard.released += 1;
    return () => void (guard.released -= 1);
  }, [guard]);
}
