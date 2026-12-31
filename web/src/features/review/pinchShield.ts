/* Keep the first pinch on the viewer for reading boards. Play and Inspect need native hover
   and presses, so their frames take the pointer again once settled and after a pinch moves on. */
import { NUDGE, type PinchToFrame } from '../../../frame/pinch-protocol.js';
import type { Point } from './usePinch.js';

/** A reading board fills its wrapper. Only the wrapper itself may forward input, never a
    comment, control or overlay above it. Leave the shield in place throughout hit testing. */
function reading(event: MouseEvent) {
  const box = event.target;
  if (!(box instanceof Element) || !box.matches('.dz-stage :is(.dz-fw, .cp-page, .vr-page)')) return null;
  const frame = box.querySelector<HTMLIFrameElement>(':scope > iframe[data-reading]');
  if (!frame || getComputedStyle(frame).pointerEvents !== 'none') return null;
  return frame;
}

function position(frame: HTMLIFrameElement, event: MouseEvent) {
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  if (!(scale > 0) || !Number.isFinite(scale)) return;
  const x = (event.clientX - rect.left) / scale;
  const y = (event.clientY - rect.top) / scale;
  if (x >= 0 && y >= 0 && x < frame.offsetWidth && y < frame.offsetHeight) return { x, y };
}

function movement(event: WheelEvent, frame: HTMLIFrameElement) {
  const mode = event.deltaMode;
  const across = event.shiftKey && !event.deltaX;
  const unit = mode === 1 ? 16 : 1;
  const dx = (across ? event.deltaY : event.deltaX) * (mode === 2 ? frame.clientWidth : unit);
  const dy = across ? 0 : event.deltaY * (mode === 2 ? frame.clientHeight : unit);
  return { dx, dy };
}

export function scrollStage(frame: HTMLIFrameElement, { dx, dy }: { dx: number; dy: number }) {
  frame.closest('.dz-stage')?.scrollBy({ left: dx, top: dy, behavior: 'instant' });
}

export function pinchShield(root: HTMLElement) {
  root.dataset['guarded'] = '';
  let at: Point | undefined;

  const off = () => {
    at = undefined;
    delete root.dataset['pinched'];
  };

  /** Where the pinch is: the pointer stands still, but a frame drawn anew at each step can only
      place it by where it was before. */
  const on = (told: Point): Point => {
    at ??= told;
    root.dataset['pinched'] = '';
    return at;
  };

  /** The frame has the pointer again once it moves on. */
  const moved = ({ clientX, clientY }: MouseEvent) => {
    if (at && Math.hypot(clientX - at.x, clientY - at.y) > NUDGE) off();
  };

  /** What a click would reach without the shield. */
  const under = ({ clientX, clientY }: MouseEvent): Element | null => {
    const settling = [...document.querySelectorAll('iframe[data-settling]')];
    if (!at && settling.length === 0) return null;
    off();
    for (const frame of settling) frame.removeAttribute('data-settling');
    const found = document.elementFromPoint(clientX, clientY);
    for (const frame of settling) frame.setAttribute('data-settling', '');
    return found;
  };

  /** A click the shield took is the frame's: it is made there. */
  const clicked = (event: MouseEvent) => {
    if (event.detail === 0 || event.button !== 0) return;
    const frame = reading(event) ?? under(event);
    if (!(frame instanceof HTMLIFrameElement) || !frame.matches('.dz-iframe:not(.is-inert)')) return;
    const point = position(frame, event);
    if (!point) return;
    off();
    event.preventDefault();
    event.stopPropagation();
    frame.contentWindow?.postMessage({ bd: 1, type: 'tapped', ...point } satisfies PinchToFrame, '*');
  };

  /** A plain scroll must not expose a reading board to the next pinch. */
  const scrolled = (event: WheelEvent) => {
    const frame = reading(event);
    if (!frame) {
      const found = under(event);
      if (found instanceof HTMLIFrameElement) found.removeAttribute('data-settling');
      return;
    }
    const point = position(frame, event);
    if (!point || !event.cancelable) return;
    event.preventDefault();
    off();
    const delta = movement(event, frame);
    frame.contentWindow?.postMessage({ bd: 1, type: 'pan', ...point, ...delta } satisfies PinchToFrame, '*');
  };

  const dispose = () => {
    off();
    delete root.dataset['guarded'];
  };

  return { on, dispose, moved, clicked, scrolled };
}
