/* The words a reader is shown, by the element they are in, for Compare (measure.ts). Words that are
   hidden, see-through, cut away or placed off the page are not shown; those further along a box that
   scrolls are, as a reader can get to them. */
import { edgesOf, type Box, type Edge } from './checks/visible.js';

const WORD = /\S+/g;

/** A box this thin that cuts its insides holds text for a screen reader alone. */
const SPOKEN = 2;

const outside = (r: DOMRect, box: Box, axis: 'x' | 'y') => {
  const [low, high] = axis === 'x' ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
  return box[high] - box[low] <= SPOKEN || Math.min(r[high], box[high]) <= Math.max(r[low], box[low]);
};

/** Whether something of a box of text is left in sight. Past a box that scrolls, those around it
    cut that box and not the text. */
function inSight(r: DOMRect, edges: Edge[]): boolean {
  if (r.width <= 0 || r.right + window.scrollX <= 0 || r.bottom + window.scrollY <= 0) return false;
  return (['x', 'y'] as const).every((axis) => {
    for (const edge of edges) {
      if (edge[axis] === 'scrolled') return true;
      if (edge[axis] === 'cut' && outside(r, edge.box, axis)) return false;
    }
    return true;
  });
}

/** An element with no box of its own (`display: contents`) is as visible as the nearest one with a
    box around it, unless it hides itself. */
function visible(el: Element): boolean {
  if (getComputedStyle(el).visibility !== 'visible') return false;
  let boxed: Element | null = el;
  while (boxed && getComputedStyle(boxed).display === 'contents') boxed = boxed.parentElement;
  return boxed?.checkVisibility({ opacityProperty: true }) ?? false;
}

function wordsOf(node: Text, holder: Element, range: Range): string[] {
  const edges = edgesOf(holder);
  return [...node.data.matchAll(WORD)].flatMap((match) => {
    range.setStart(node, match.index);
    range.setEnd(node, match.index + match[0].length);
    return [...range.getClientRects()].some((r) => inSight(r, edges)) ? [match[0]] : [];
  });
}

/** What a field shows, which is no text of the page. */
function fieldWords(el: Element): string {
  if (el instanceof HTMLSelectElement) return [...el.selectedOptions].map((o) => o.text).join(' ');
  if (el instanceof HTMLTextAreaElement) return el.value || el.placeholder;
  if (!(el instanceof HTMLInputElement) || ['checkbox', 'radio', 'password', 'hidden', 'range'].includes(el.type))
    return '';
  return el.value || el.placeholder;
}

/** Text a style writes before or after an element. */
const styledWords = (el: Element) =>
  ['::before', '::after'].flatMap((pseudo) => {
    const { content, display, visibility } = getComputedStyle(el, pseudo);
    const said = /^"(.*)"$/s.exec(content)?.[1];
    return said?.trim() && display !== 'none' && visibility === 'visible' ? [said] : [];
  });

/** The nearest of these elements at or above one. */
function ownerOf(el: Element | null, among: ReadonlyMap<Element, unknown>): Element | null {
  let at = el;
  while (at && !among.has(at)) at = at.parentElement;
  return at;
}

/** The words shown in each of these elements and in none of the others inside it. */
export function wordsShown(among: ReadonlyMap<Element, unknown>): Map<Element, string> {
  const out = new Map<Element, string[]>();
  const add = (owner: Element, words: string[]) => {
    if (words.length > 0) out.set(owner, [...(out.get(owner) ?? []), ...words]);
  };
  for (const el of among.keys()) {
    if (!visible(el)) continue;
    add(el, [...styledWords(el), ...(fieldWords(el).match(WORD) ?? [])]);
  }
  const range = document.createRange();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode() as Text | null; node; node = texts.nextNode() as Text | null) {
    const holder = node.parentElement;
    const owner = ownerOf(holder, among);
    // A field's own text is read above, as what it shows.
    if (!holder || !owner || holder.closest('select, textarea, style, script') || !visible(holder)) continue;
    add(owner, wordsOf(node, holder, range));
  }
  return new Map([...out].map(([el, words]) => [el, words.join(' ')]));
}
