/* An ended move is kept over the page for the tools' line (motion-run.ts), and no press reaches the
   page under it. It is let go as soon as the pointer comes to rest on the page: one on its way to
   the panel keeps it. A press that comes sooner is made on the page once it is free. */

/** How long the pointer is still before the page is taken to be what it came for. */
const STILL_MS = 60;

export function restIn(resting: () => boolean, release: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let early = false;
  const stay = () => clearTimeout(timer);
  const moved = () => {
    stay();
    if (resting()) timer = setTimeout(() => resting() && release(), STILL_MS);
  };
  /** Makes the press again where it was, two frames on: the browser ends the move with the next. */
  const again = ({ clientX, clientY }: MouseEvent) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const under = document.elementFromPoint(clientX, clientY);
        if (!(under instanceof HTMLElement || under instanceof SVGElement)) return;
        under.closest<HTMLElement>('a, button, input, select, textarea, [tabindex]')?.focus();
        under.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, view: window }),
        );
      }),
    );
  document.addEventListener('pointermove', moved, true);
  document.documentElement.addEventListener('pointerleave', stay);
  document.addEventListener('pointerdown', () => (early = resting()), true);
  document.addEventListener(
    'click',
    (event) => {
      if (!early) return;
      early = false;
      event.stopImmediatePropagation();
      event.preventDefault();
      again(event);
    },
    true,
  );
}
