/* After a pinch over a live page, the viewer takes the pointer from its frame until it moves, and
   from a frame just put up or resized for a moment (../design/useSettling.ts). The
   browser asks only a pinch's first event whether the page wants the pinch. A frame in a process of
   its own, just drawn at another size, can fail to answer for the next pinch, and the browser then
   magnifies the whole window. The viewer's own page always answers. A pinch under way stays with the
   frame it began on, whatever the pointer is over. */
import { NUDGE, type PinchToFrame } from '../../../frame/pinch-protocol.js';
import type { Point } from './usePinch.js';

export function pinchShield(root: HTMLElement) {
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
    const frame = under(event);
    if (!(frame instanceof HTMLIFrameElement) || frame.offsetWidth === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = frame.getBoundingClientRect();
    const scale = rect.width / frame.offsetWidth;
    const [x, y] = [(event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale];
    frame.contentWindow?.postMessage({ bd: 1, type: 'tapped', x, y } satisfies PinchToFrame, '*');
  };

  /** A plain scroll the shield took: it is no pinch, so the frame has the pointer again. */
  const scrolled = (event: WheelEvent) => {
    const frame = under(event);
    if (frame instanceof HTMLIFrameElement) frame.removeAttribute('data-settling');
  };

  return { on, off, moved, clicked, scrolled };
}
