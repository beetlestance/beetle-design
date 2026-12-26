/* Drawing nobody is waiting for holds off while the reader is doing something, and while the tab is
   hidden. The app's own events are heard here; a live frame says its own (LiveFrame.tsx). */

/** How long after the reader last did something the next drawing may start. */
const QUIET_MS = 400;

let last = -QUIET_MS;

/** The reader did something. */
export const acted = () => {
  last = performance.now();
};

for (const type of ['pointerdown', 'wheel', 'scroll', 'keydown'] as const)
  document.addEventListener(type, acted, { capture: true, passive: true });

/** Resolves once the tab is looked at and the reader has been still for a moment, `still` ms. */
export const quiet = (still: number = QUIET_MS, signal?: AbortSignal) =>
  new Promise<void>((done, fail) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      fail(signal?.reason);
    };
    const check = () => {
      if (document.visibilityState !== 'visible')
        return document.addEventListener('visibilitychange', check, { once: true });
      const left = last + still - performance.now();
      if (left > 0) timer = setTimeout(check, left);
      else {
        signal?.removeEventListener('abort', abort);
        done();
      }
    };
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    check();
  });
