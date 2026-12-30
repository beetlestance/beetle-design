/* After a pinch over a live page, the viewer takes the pointer from its frame until it moves. The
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

  /** Whether the pointer has moved on. */
  const moved = ({ clientX, clientY }: MouseEvent): boolean => {
    if (!at || Math.hypot(clientX - at.x, clientY - at.y) <= NUDGE) return false;
    off();
    return true;
  };

  /** A click before the pointer moved is the frame's: it is made there. */
  const clicked = (event: MouseEvent) => {
    if (!at) return;
    off();
    const frame = document.elementFromPoint(event.clientX, event.clientY);
    if (!(frame instanceof HTMLIFrameElement) || frame.offsetWidth === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = frame.getBoundingClientRect();
    const scale = rect.width / frame.offsetWidth;
    const [x, y] = [(event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale];
    frame.contentWindow?.postMessage({ bd: 1, type: 'tapped', x, y } satisfies PinchToFrame, '*');
  };

  return { on, off, moved, clicked };
}
