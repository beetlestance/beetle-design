/* A button or other control that cannot be pressed: cut away by what is around it, past an edge
   the page cannot be scrolled to, or squeezed to nothing. */
import { rectOf, styleOf } from './measures.js';
import type { Found } from './shape.js';
import { edgesOf, type Box, type Edge } from './visible.js';

const CONTROL =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="checkbox"], [role="switch"], [data-opens]';

/** Hidden on purpose, by itself or with what holds it. No box is asked first: reading the styles
    up from each control in a `display: none` part takes seconds on a screen with many. */
function isMeantHidden(el: Element): boolean {
  if (el.getClientRects().length === 0 || el.closest('[inert], [aria-hidden="true"]')) return true;
  for (let at: Element | null = el; at; at = at.parentElement) if (styleOf(at).opacity === '0') return true;
  return styleOf(el).visibility !== 'visible';
}

type Side = 'x' | 'y';
const ends = (box: Box, side: Side) =>
  (side === 'x' ? [box.left, box.right] : [box.top, box.bottom]) as [number, number];

/** Less than half of it is left by the first edge that does not scroll it into view. */
function isCutAway(box: DOMRect, edges: Edge[], side: Side): boolean {
  const [from, to] = ends(box, side);
  for (const edge of edges) {
    if (edge[side] === 'scrolled') return false;
    if (edge[side] !== 'cut') continue;
    const [low, high] = ends(edge.box, side);
    if (Math.min(to, high) - Math.max(from, low) < (to - from) / 2) return true;
  }
  return false;
}

const cuts = (overflow: 'overflowX' | 'overflowY') =>
  [document.documentElement, document.body].some((el) => /^(hidden|clip)$/.test(styleOf(el)[overflow]));

/** Outside the window where the page does not scroll to. */
function isOffPage(box: DOMRect): boolean {
  const { clientWidth, clientHeight } = document.documentElement;
  const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const rtl = styleOf(document.documentElement).direction === 'rtl';
  const x = rtl ? clientWidth - middle.x : middle.x;
  if (x + (rtl ? -1 : 1) * window.scrollX < 0 || middle.y + window.scrollY < 0) return true;
  return (x > clientWidth && cuts('overflowX')) || (middle.y > clientHeight && cuts('overflowY'));
}

function lostAs(el: Element): string | undefined {
  const box = rectOf(el);
  if (box.width < 4 || box.height < 4) return 'It is squeezed to almost nothing';
  // Its own overflow cuts its content, not itself.
  const edges = edgesOf(el).filter((e) => e.element !== el);
  if (isCutAway(box, edges, 'x') || isCutAway(box, edges, 'y')) return 'What is around it cuts it off';
  return isOffPage(box) ? 'It is outside the screen and the page does not scroll to it' : undefined;
}

const nameOf = (el: Element) => {
  const said = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return said ? `“${said.length > 40 ? `${said.slice(0, 39)}…` : said}”` : 'A control';
};

export function outOfReach(): Found[] {
  return [...document.body.querySelectorAll(CONTROL)].flatMap((element) => {
    if (isMeantHidden(element)) return [];
    const how = lostAs(element);
    return how ? [{ element, happens: `${how}, so ${nameOf(element)} cannot be pressed.` }] : [];
  });
}
