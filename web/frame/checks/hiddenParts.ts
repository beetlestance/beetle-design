/* axe reads every element, those inside a `display: none` part too. A screen that holds its menus,
   sheets and states in one page can have nearly all its elements there, and axe then takes many
   seconds over what nobody sees. So what is in those parts is taken out while it runs, but for what
   a `:has()` rule or a name looks for, and the same nodes are put back after. */
import { Boxes } from '../seen-boxes.js';
import { sheetIndex, sheets } from './sheetIndex.js';
import { hold } from '../still.js';
import { HasSelectors } from './hasSelectors.js';

/** Attributes that name another element by its id. */
const NAMES = [
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'aria-owns',
  'aria-activedescendant',
  'aria-errormessage',
  'aria-details',
  'aria-flowto',
  'for',
  'headers',
  'list',
  'href',
];
const NAMING = NAMES.map((name) => `[${name}]`).join(', ');

/** Never taken apart: what names the thing around it, what holds a choice or a shape that taking
    apart could change, and styles. */
const WHOLE = /^(label|legend|caption|figcaption|select|textarea|tr|thead|tbody|tfoot|colgroup|map|style|audio|video)$/;

/** Stays where it is: media stops when taken out and axe asks about it, styles apply from anywhere,
    and a drawing's definitions are used from outside it. */
const STAYS = 'audio, video, style, map, svg:has([id])';

interface Page {
  /** Every element with a box, the page's own two included. */
  shown: Element[];
  selectors: HasSelectors;
  /** The outermost `display: none` elements. */
  hidden: Set<Element>;
}

const hiddenByStyle = (el: Element) => getComputedStyle(el).display === 'none';

function nested(rule: CSSRule) {
  for (let parent = rule.parentRule; parent; parent = parent.parentRule)
    if (parent instanceof CSSStyleRule) return true;
  return false;
}

// Reuse comparison's box test only on the intact page. After pruning, selectors
// may match different elements, so the guard still reads display directly.
function hiddenReader(selectors: HasSelectors) {
  let imported = false;
  const boxes = new Boxes();
  for (const sheet of sheets())
    for (const rule of sheetIndex(sheet).visibility) {
      selectors.rule(rule);
      if (rule instanceof CSSImportRule) imported = true;
      if (imported) continue;
      if (rule instanceof CSSKeyframesRule) for (const frame of rule.cssRules) boxes.rule(frame, true);
      boxes.rule(rule, nested(rule));
    }
  if (imported) return hiddenByStyle;
  return (el: Element) => boxes.hidden(el) || hiddenByStyle(el);
}

function pageParts(): Page {
  const selectors = new HasSelectors();
  const hidden = hiddenReader(selectors);
  const page: Page = { shown: [document.documentElement, document.body], hidden: new Set(), selectors };
  const walk = (parent: Element) => {
    for (const el of parent.children)
      if (hidden(el)) page.hidden.add(el);
      else {
        page.shown.push(el);
        walk(el);
      }
  };
  walk(document.body);
  return page;
}

/** The hidden part an element is in; undefined for one that is not in any. */
function partOf(el: Element, hidden: Set<Element>): Element | undefined {
  for (let at: Element | null = el; at; at = at.parentElement) if (hidden.has(at)) return at;
  return undefined;
}

function* idsNamedBy(el: Element) {
  for (const name of NAMES) {
    const value = el.getAttribute(name);
    if (!value) continue;
    for (const token of value.split(/\s+/)) {
      const id = token.startsWith('#') ? token.slice(1) : token;
      if (id) yield id;
    }
  }
}

interface Link {
  from: Element;
  to: Element;
}

/** Preserve every duplicate and every reference to one, even when hidden.
    Resolve names once for both duplicate detection and the dependency walk. */
function linked(need: (element: Element) => void) {
  const repeated = new Set<string>();
  const seen = new Map<string, Element>();
  for (const el of document.querySelectorAll('[id]')) {
    const first = seen.get(el.id);
    if (!first) seen.set(el.id, el);
    else {
      repeated.add(el.id);
      need(first);
      need(el);
    }
  }
  const links: Link[] = [];
  for (const from of document.body.querySelectorAll(NAMING))
    for (const id of idsNamedBy(from)) {
      if (repeated.has(id)) need(from);
      const to = document.getElementById(id);
      if (to) links.push({ from, to });
    }
  return links;
}

/** The elements inside hidden parts that stay with all that is in them: what an element outside
    names, a label of a control outside, a repeated id, and what STAYS says. */
function neededWhole(hidden: Set<Element>): Set<Element> {
  const needed = new Set<Element>();
  const need = (el: Element) => {
    if (partOf(el, hidden)) needed.add(el);
  };
  document.body.querySelectorAll(STAYS).forEach(need);
  const links = linked(need);
  for (const { from, to } of links) if (from.localName === 'label' && !partOf(to, hidden)) need(from);
  // What is shown names, and what a kept element names, and so on.
  const read = (el: Element) => !partOf(el, hidden) || partOf(el, needed) !== undefined;
  let before = -1;
  while (before !== needed.size) {
    before = needed.size;
    for (const { from, to } of links) if (read(from)) need(to);
  }
  return needed;
}

interface Keeping {
  /** These stay with all that is in them. */
  whole: Set<Element>;
  /** These stay, and so do the elements around them; what else is in them goes. */
  some: Set<Element>;
}

function keeping({ hidden, selectors }: Page): Keeping {
  const whole = neededWhole(hidden);
  const some = new Set<Element>();
  const found = selectors.matches(hidden);
  for (const el of [...whole, ...found]) {
    const part = partOf(el, hidden);
    for (let at: Element | null = el; part && at && at !== part && !some.has(at); at = at.parentElement) some.add(at);
  }
  return { whole, some };
}

const canPrune = (el: Element, whole: Set<Element>) =>
  el instanceof HTMLElement && el.firstElementChild !== null && !WHOLE.test(el.localName) && !whole.has(el);

/** Takes out of an element what nothing asks for, noting how to put it back. Where no element
    stays, a space does, so that it does not come to match `:empty`. */
interface Edit {
  parent: Element;
  before: ChildNode[];
  after: (ChildNode | string)[];
}

function planEdits(el: Element, keep: Keeping, edits: Edit[]) {
  if (!canPrune(el, keep.whole)) return;
  const nodes = [...el.childNodes];
  const staying = nodes.filter((node) => !(node instanceof Element) || keep.some.has(node));
  if (staying.length < nodes.length) {
    const after = staying.some((node) => node instanceof Element) ? staying : [' '];
    edits.push({ parent: el, before: nodes, after });
  }
  for (const node of staying) if (node instanceof Element) planEdits(node, keep, edits);
}

/** What axe reads of an element's style, and what would show that another rule now matches it. */
const READ = [
  'display',
  'visibility',
  'opacity',
  'position',
  'z-index',
  'float',
  'overflow',
  'clip-path',
  'transform',
  'filter',
  'mix-blend-mode',
  'pointer-events',
  'color',
  'background-color',
  'background-image',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'white-space',
  'text-decoration',
  'text-shadow',
  '-webkit-text-stroke',
  'border-color',
  'border-style',
  'outline',
  'box-shadow',
  'animation-name',
];
const READ_OF_PSEUDO = ['content', 'display', 'position', 'width', 'height', 'color', 'background-color', 'opacity'];

const styleRead = (style: CSSStyleDeclaration, names: string[]) =>
  names.map((name) => style.getPropertyValue(name)).join('|');

// Pseudo-elements with no generated content have no box. A change to
// generated content still changes the snapshot and triggers the full audit.
function pseudo(el: Element, side: string) {
  const style = getComputedStyle(el, side);
  const content = style.content;
  return content === 'none' || content === 'normal' ? content : styleRead(style, READ_OF_PSEUDO);
}

function lookOf(el: Element): string {
  const { x, y, width, height } = el.getBoundingClientRect();
  return [
    `${x} ${y} ${width} ${height}`,
    styleRead(getComputedStyle(el), READ),
    pseudo(el, '::before'),
    pseudo(el, '::after'),
  ].join('|');
}

/** Takes what it can out of the hidden parts, and gives back how to undo it; or undefined, with the
    page whole, where that would change what is shown.

    The guard is needed because a selector can read what is inside a hidden part and style something
    else by it: `:has()` above all. So what is shown is read before and after, and any difference,
    a part that is no longer hidden or a transition that starts gives up. */
function leftOut(): (() => void) | undefined {
  const page = pageParts();
  if (![...page.hidden].some((el) => el.firstElementChild)) return;
  const keep = keeping(page);
  const edits: Edit[] = [];
  for (const part of page.hidden) planEdits(part, keep, edits);
  // With no edits there is no need to snapshot or remeasure the visible page.
  if (!edits.length) return;
  const before = page.shown.map(lookOf);
  const moving = new Set(document.getAnimations());
  const putBack = () => {
    for (const edit of edits) edit.parent.replaceChildren(...edit.before);
  };
  for (const edit of edits) edit.parent.replaceChildren(...edit.after);
  const same =
    page.shown.every((el, i) => lookOf(el) === before[i]) &&
    [...page.hidden].every(hiddenByStyle) &&
    document.getAnimations().every((animation) => moving.has(animation));
  if (same) return putBack;
  putBack();
  // Ends what the change and its undoing set moving.
  hold();
  return undefined;
}

/** Runs `read` on the page without the insides of its hidden parts where that looks the same, and
    on the whole page otherwise. Element references stay good: the same nodes are put back. */
export async function withoutHiddenInsides<T>(read: () => Promise<T>, took: Record<string, number>): Promise<T> {
  const start = performance.now();
  const putBack = leftOut();
  const ready = performance.now();
  took['accessibility.prepare'] = ready - start;
  try {
    return await read();
  } finally {
    const done = performance.now();
    took['accessibility.rules'] = done - ready;
    putBack?.();
    took['accessibility.restore'] = performance.now() - done;
  }
}
