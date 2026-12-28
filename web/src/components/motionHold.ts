/* While a move holds the page still (components/motion.ts), a frame that is already on screen is not
   asked to draw: a frame has its own process, so its new page would show through the held page, then
   give way to the old picture. What it is to be asked waits until the old page has been captured. */

let waiting: (() => void)[] | undefined;

/** Runs `ask` now, or once the running move has captured the old page. */
export function onceCaptured(ask: () => void): void {
  if (waiting) waiting.push(ask);
  else ask();
}

export function hold(): void {
  waiting ??= [];
}

export function release(): void {
  const asks = waiting;
  waiting = undefined;
  asks?.forEach((ask) => ask());
}
