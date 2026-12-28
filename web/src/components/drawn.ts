/* Whether a view that is being drawn under the old one (Held.tsx) has all its first screen shows. */

/** What says by itself that it is on its way. */
const WAITING = '[data-pending], main[role="status"], main .msg-going, main [aria-busy="true"]';

/** Loaded, and no longer waiting to come in (pictures.ts). */
const loaded = (image: HTMLImageElement) =>
  image.getAttribute('src') !== null && image.complete && image.style.opacity !== '0';

function inView(element: Element, view: DOMRect): boolean {
  const box = element.getBoundingClientRect();
  return box.bottom > view.top && box.top < view.bottom && box.right > view.left && box.left < view.right;
}

/** The pictures of a grid that are on screen; those out of it wait to be scrolled to. */
function gridIn(main: Element): boolean {
  const grid = main.querySelector('.mx-grid');
  if (!grid) return true;
  const view = grid.getBoundingClientRect();
  return [...grid.querySelectorAll<HTMLImageElement>('img.dz-cell-page')].every(
    (image) => !inView(image.parentElement!, view) || loaded(image),
  );
}

/** Home's pictures that are on screen; a card with none to show has no child to wait for. */
function cardsIn(view: Element): boolean {
  const screen = new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  return [...view.querySelectorAll('.home-shot img')].every(
    (image) => !inView(image.parentElement!, screen) || loaded(image as HTMLImageElement),
  );
}

export function drawn(view: Element): boolean {
  const main = view.querySelector('main');
  if (!main || view.querySelector(WAITING)) return false;
  const eager = view.querySelectorAll<HTMLImageElement>('img[src]:not([loading="lazy"], .dz-cell-page)');
  return [...eager].every((image) => image.complete) && gridIn(main) && cardsIn(view);
}
