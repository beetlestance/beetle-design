/* Where a menu's card stands: below a control of the top bar, above one of the bottom bar, beside
   the left panel. Always inside the window and never over the bar; a long card scrolls inside. */

export type Place = 'below' | 'above' | 'side';

/** From the window's edge, from a bar or the panel, and under the path for a card beside it. */
const EDGE = 8;
const GAP = 8;
const NEAR = 4;
/** A card flips to the other side of its control only where it has less room than this. */
const ENOUGH = 240;
const BARS = '.rv-path, .rv-bar, .rv-dock, .chrome-lead, .chrome-tools';

const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

function put(card: HTMLElement, left: number, top: number, maxHeight: number) {
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
  card.style.maxHeight = `${Math.round(maxHeight)}px`;
}

/** The first row's distance from its card's top, so that it can stand level with a control. */
const firstRowAt = (card: HTMLElement) => card.querySelector<HTMLElement>(':scope > .menu-row')?.offsetTop ?? 0;

/** Where the room under `anchor` ends: the window, or the bottom bar when it lies below. */
function floorUnder(anchor: DOMRect) {
  const dock = document.querySelector('.rv-dock')?.getBoundingClientRect();
  return dock && dock.top >= anchor.bottom ? dock.top : window.innerHeight;
}

function underOrOver(card: HTMLElement, anchor: HTMLElement, place: 'below' | 'above') {
  const at = anchor.getBoundingClientRect();
  const bar = (anchor.closest(BARS) ?? anchor).getBoundingClientRect();
  const under = floorUnder(at) - bar.bottom - GAP - EDGE;
  const over = bar.top - GAP - EDGE;
  const [wanted, other] = place === 'below' ? [under, over] : [over, under];
  const keep = wanted >= Math.min(card.scrollHeight, ENOUGH) || wanted >= other;
  const below = (place === 'below') === keep;
  const room = below ? under : over;
  const height = Math.min(card.scrollHeight, room);
  const left = within(at.left, EDGE, window.innerWidth - card.offsetWidth - EDGE);
  put(card, left, below ? bar.bottom + GAP : bar.top - GAP - height, room);
}

/** Beside the panel, over the picture, the first row level with the control. */
function beside(card: HTMLElement, anchor: HTMLElement) {
  const panel = (anchor.closest('.dz-rail') ?? anchor).getBoundingClientRect();
  const left = panel.right + GAP;
  // A panel as wide as the window has no side to open at.
  if (left + card.offsetWidth > window.innerWidth - EDGE) return underOrOver(card, anchor, 'below');
  const bar = document.querySelector('.rv-path')?.getBoundingClientRect();
  const ceiling = bar ? bar.bottom + NEAR : EDGE;
  const height = Math.min(card.scrollHeight, window.innerHeight - ceiling - EDGE);
  const level = anchor.getBoundingClientRect().top - firstRowAt(card);
  const top = within(level, ceiling, window.innerHeight - EDGE - height);
  put(card, left, top, window.innerHeight - EDGE - top);
}

export function placeCard(card: HTMLElement, anchor: HTMLElement, place: Place) {
  if (place === 'side') beside(card, anchor);
  else underOrOver(card, anchor, place);
}
