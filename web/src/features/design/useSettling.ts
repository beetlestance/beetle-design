import { useLayoutEffect, useRef, type RefObject } from 'react';
import { sameDrawing } from './sharing.js';
import type { LiveFrameProps } from './liveFrameProps.js';

/** How long a frame is left alone after it was put up, drawn or given another size, in ms. */
const SETTLES_MS = 1500;

type Shown = Pick<LiveFrameProps, 'width' | 'height' | 'scale' | 'payload'>;

/** Whether the frame shows the same page at the same size. What it draws is made anew with each render
    (after every scroll too), so it is compared by what it holds. Play goes from move to move. */
const isSame = (a: Shown, b: Shown) =>
  a.width === b.width &&
  a.height === b.height &&
  a.scale === b.scale &&
  a.payload.run === b.payload.run &&
  (b.payload.run || a.payload === b.payload || sameDrawing(a.payload, b.payload));

/** Says on a live frame (`data-settling`) that it was put up, or changed its size or its page, a moment ago
    (not from move to move in Play). The
    viewer has the pointer over it until then: a pinch that began on it could go to the browser
    (../review/pinchShield.ts). A thumbnail never takes the pointer. */
export function useSettling(frame: RefObject<HTMLIFrameElement | null>, inert: boolean, shown: Shown) {
  const last = useRef<Shown>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { width, height, scale, payload } = shown;
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element || inert) return;
    const now = { width, height, scale, payload };
    const same = last.current !== undefined && isSame(last.current, now);
    last.current = now;
    if (same) return;
    const wait = () => {
      timer.current = setTimeout(() => {
        // Not drawn yet: its time starts anew.
        if (element.hasAttribute('data-pending')) wait();
        else element.removeAttribute('data-settling');
      }, SETTLES_MS);
    };
    clearTimeout(timer.current);
    element.setAttribute('data-settling', '');
    wait();
  }, [frame, inert, width, height, scale, payload]);
  // A view that was put away and comes back settles again.
  useLayoutEffect(
    () => () => {
      clearTimeout(timer.current);
      last.current = undefined;
    },
    [],
  );
}
