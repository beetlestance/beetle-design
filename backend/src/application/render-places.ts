/* Places among the renderer's jobs that someone waits for. One too many waits its turn: a renderer
   at work is busy, which is not the same as one that is not there. */
const PLACES = 8;
/** Longest a request stands in line before it is told to ask again. */
const LINE_MS = 45_000;
/** Longest a job someone waits for is left with the worker, however often it says it is at work. */
export const ASKED_MS = 10 * 60_000;
/** How long such a request's connection may be quiet. */
export const ANSWERED_WITHIN_MS = LINE_MS + ASKED_MS + 60_000;

/** No place came free in time; nothing was asked of the renderer. */
export class RendererBusy extends Error {}

let taken = 0;
const line: (() => void)[] = [];

function give() {
  const next = line.shift();
  if (next) next();
  else taken--;
}

/** Takes a place, the answer to which gives it back. Waits for one, at most `waitMs` where given. */
export async function takePlace(signal: AbortSignal, waitMs: number | undefined = LINE_MS): Promise<() => void> {
  signal.throwIfAborted();
  if (taken < PLACES) {
    taken++;
    return give;
  }
  return new Promise((resolve, reject) => {
    let timer: NodeJS.Timeout | undefined;
    const settle = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    };
    const turn = () => {
      settle();
      resolve(give);
    };
    const leave = (why: Error) => {
      settle();
      line.splice(line.indexOf(turn), 1);
      reject(why);
    };
    const stop = () => leave(signal.reason as Error);
    signal.addEventListener('abort', stop, { once: true });
    if (Number.isFinite(waitMs)) timer = setTimeout(() => leave(new RendererBusy()), waitMs);
    line.push(turn);
  });
}
