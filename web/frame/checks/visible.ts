/* Where text and controls can be seen: their boxes, cut by whatever around them hides what does
   not fit. */

import { kept, rectOf, styleOf } from './measures.js';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const HIDES = /^(hidden|clip)$/;
const SCROLLS = /^(auto|scroll)$/;

export const across = (a: Box, b: Box) => Math.min(a.right, b.right) - Math.max(a.left, b.left);
export const down = (a: Box, b: Box) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
export const sizeOf = (b: Box) => ({ width: b.right - b.left, height: b.bottom - b.top });

/** Its own text, not its children's. */
export const textNodes = (el: Element) =>
  kept('text nodes', el, () => [...el.childNodes].filter((n): n is Text => n instanceof Text && n.data.trim() !== ''));

/** The lines of an element's own text, each about as tall as its letters: a line's box is taller,
    and in tight type it runs into the next one. */
export const linesOf = (el: Element): Box[] => kept('lines', el, () => measureLines(el));

function measureLines(el: Element): Box[] {
  const letters = parseFloat(styleOf(el).fontSize) * 0.7;
  const range = kept('line range', document.body, () => document.createRange());
  return textNodes(el).flatMap((node) => {
    range.selectNodeContents(node);
    return [...range.getClientRects()].map(({ left, right, top, bottom }) => {
      const spare = Math.max(0, (bottom - top - letters) / 2);
      return { left, right, top: top + spare, bottom: bottom - spare };
    });
  });
}

/** What an ancestor (or the element itself) does with what does not fit in it. */
export interface Edge {
  element: Element;
  box: Box;
  /** Cut off, or reached by scrolling. */
  x: 'cut' | 'scrolled' | undefined;
  y: 'cut' | 'scrolled' | undefined;
}

const kind = (overflow: string): Edge['x'] =>
  HIDES.test(overflow) ? 'cut' : SCROLLS.test(overflow) ? 'scrolled' : undefined;

/** Whether an ancestor holds a positioned element: what lies between the two does not cut it. */
function holds({ position, transform, filter, perspective }: CSSStyleDeclaration, lifted: string): boolean {
  const moved = transform !== 'none' || filter !== 'none' || perspective !== 'none';
  return moved || (lifted === 'absolute' && position !== 'static');
}

/** Everything from the element up that hides what does not fit, the nearest first. An inline
    element hides nothing, and the page itself scrolls. */
export const edgesOf = (el: Element): Edge[] => edgesFrom(el, '');

/** As `edgesOf`, above a positioned element (`lifted` is how): an ancestor that does not hold it
    does not cut it. Kept for each way, as all inside a box go up through the same ancestors. */
function edgesFrom(el: Element | null, lifted: string): Edge[] {
  if (!el || el === document.body) return [];
  return kept(`edges ${lifted}`, el, () => {
    const style = styleOf(el);
    if (lifted && !holds(style, lifted)) return edgesFrom(el.parentElement, lifted);
    const above = edgesFrom(el.parentElement, /^(absolute|fixed)$/.test(style.position) ? style.position : '');
    const own = edgeOf(el, style);
    return own ? [own, ...above] : above;
  });
}

function edgeOf(element: Element, { overflowX, overflowY, display }: CSSStyleDeclaration): Edge | undefined {
  const edge = { x: kind(overflowX), y: kind(overflowY) };
  if (display === 'inline' || (!edge.x && !edge.y)) return undefined;
  const { left, top, right, bottom } = rectOf(element);
  return { element, box: { left, top, right, bottom }, ...edge };
}

/** The part of a box that the edges leave on screen; undefined when none of it is. */
export function seen(box: Box, edges: Edge[]): Box | undefined {
  const out = { ...box };
  for (const edge of edges) {
    if (edge.x)
      Object.assign(out, { left: Math.max(out.left, edge.box.left), right: Math.min(out.right, edge.box.right) });
    if (edge.y)
      Object.assign(out, { top: Math.max(out.top, edge.box.top), bottom: Math.min(out.bottom, edge.box.bottom) });
  }
  return out.right > out.left && out.bottom > out.top ? out : undefined;
}

/** The ancestors of `el` below `top`, itself first. */
export function branch(el: Element, top: Element): Element[] {
  const out: Element[] = [];
  for (let at: Element | null = el; at && at !== top; at = at.parentElement) out.push(at);
  return out;
}

export function commonOf(a: Element, b: Element): Element {
  let at: Element = a;
  while (!at.contains(b) && at.parentElement) at = at.parentElement;
  return at;
}

/** Placed apart from the page's flow, which then lies or scrolls under it: a fixed bar, a dialog. */
export const layered = (el: Element) => /^(absolute|fixed|sticky)$/.test(styleOf(el).position);

const SIDES = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const;

/** Taken out of the flow, or moved from its place in it, other than by a margin: over something
    else on purpose. */
export const placed = (el: Element): boolean => kept('placed', el, () => isPlaced(el));

function isPlaced(el: Element): boolean {
  const style = styleOf(el);
  if (layered(el)) return true;
  if (style.position === 'relative' && [style.top, style.left, style.right, style.bottom].some((v) => parseFloat(v)))
    return true;
  return style.transform !== 'none' || style.translate !== 'none' || style.float !== 'none';
}

/** Also pulled there by a negative margin. */
export const lifted = (el: Element): boolean =>
  kept('lifted', el, () => placed(el) || SIDES.some((side) => parseFloat(styleOf(el)[side]) < 0));
