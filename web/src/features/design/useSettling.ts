import { useLayoutEffect, type RefObject } from 'react';

/** How long a frame is left alone after it was put up, drawn or given another size, in ms. */
const SETTLES_MS = 1500;

/** Says on a live frame (`data-settling`) that it was put up, or changed its size or its page, a moment ago
    (not from move to move in Play). The
    viewer has the pointer over it until then: a pinch that began on it could go to the browser
    (../review/pinchShield.ts). A thumbnail never takes the pointer. */
export function useSettling(frame: RefObject<HTMLIFrameElement | null>, inert: boolean, drawn: readonly unknown[]) {
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element || inert) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        // Not drawn yet: its time starts anew.
        if (element.hasAttribute('data-pending')) wait();
        else element.removeAttribute('data-settling');
      }, SETTLES_MS);
    };
    element.setAttribute('data-settling', '');
    wait();
    return () => clearTimeout(timer);
  }, [inert, ...drawn]);
}
