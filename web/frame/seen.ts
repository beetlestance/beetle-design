/* What a reader gets of the page, as one list, so that two versions of a screen can be held against
   each other without pixels (a sandboxed frame has none to give): what paints and where, each word
   and how it is set, pictures, controls with their values, and the roles and names a reader is told.
   Markup that draws nothing (a wrapper, a class, an id) is not in it, so a screen rebuilt from
   components that looks and reads the same is the same. What cannot be judged is put in, because a
   missed difference is worse than an extra one. Raise COMPARE_RUN (contracts/src/results.ts) when
   what is listed changes. */
import { interactionStyles, type Interactions } from './seen-interactions.js';
import { paintOf, pseudoOf, textStyle } from './seen-paint.js';
import { semanticsOf, pictureOf } from './seen-content.js';

interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What an ancestor does to all that is inside it. */
interface Around {
  /** What it cuts to; undefined where nothing is cut. */
  clip: Area | undefined;
  /** Opacity, filters, transforms, blending and the lines drawn under text. */
  effects: string;
}

interface Going {
  out: string[];
  interactions: Interactions;
}

const round = (v: number) => Math.round(v);

const boxOf = (r: DOMRect) =>
  `${round(r.left + window.scrollX)},${round(r.top + window.scrollY)},${round(r.width)},${round(r.height)}`;

/** Whether nothing of a box is left inside what cuts it. */
const cutAway = (r: DOMRect, clip: Area | undefined) =>
  clip !== undefined &&
  (Math.min(r.right, clip.right) <= Math.max(r.left, clip.left) || r.bottom <= clip.top || r.top >= clip.bottom);

/** The part of a box inside what cuts it, as said when that is not all of it. */
function cutTo(r: DOMRect, clip: Area | undefined): string {
  if (!clip) return '';
  const past = r.left < clip.left - 1 || r.right > clip.right + 1 || r.top < clip.top - 1 || r.bottom > clip.bottom + 1;
  if (!past) return '';
  const sides = [clip.left - r.left, clip.top - r.top, r.right - clip.right, r.bottom - clip.bottom];
  return ` cut ${sides.map((v) => Math.max(0, round(v))).join(',')}`;
}

const EFFECTS = [
  ['opacity', '1'],
  ['filter', 'none'],
  ['transform', 'none'],
  ['mix-blend-mode', 'normal'],
  ['clip-path', 'none'],
  ['mask-image', 'none'],
  ['text-decoration-line', 'none'],
] as const;

function effectsOf(style: CSSStyleDeclaration): string {
  return EFFECTS.flatMap(([name, none]) => {
    const value = style.getPropertyValue(name);
    if (!value || value === none) return [];
    const colour = name === 'text-decoration-line' ? ` ${style.textDecorationColor} ${style.textDecorationStyle}` : '';
    return [`${name}:${value}${colour}`];
  }).join(';');
}

const cuts = (overflow: string) => overflow === 'hidden' || overflow === 'clip';

type Clip = Around['clip'];

const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll';

/** How far before its own edges a box that scrolls can still be scrolled: what is further that way
    is never brought into view. Asked of the box, as a reversed or right-to-left one scrolls the
    other way. */
function reachBack(el: Element): { x: number; y: number } {
  const was = { left: el.scrollLeft, top: el.scrollTop };
  el.scrollTo({ left: -1e7, top: -1e7, behavior: 'instant' });
  const back = { x: was.left - el.scrollLeft, y: was.top - el.scrollTop };
  el.scrollTo({ ...was, behavior: 'instant' });
  return back;
}

/** The page's own scrolling is the window's, whichever of the two names it. */
const ofPage = (el: Element) => el === document.documentElement || el === document.body;

const EVERYWHERE: Area = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 };

/** The edges an element cuts at; undefined where it cuts at none. */
function cutting(el: Element, style: CSSStyleDeclaration): Area | undefined {
  const [x, y] = [cuts(style.overflowX), cuts(style.overflowY)];
  if (!x && !y) return undefined;
  const r = el.getBoundingClientRect();
  return {
    left: x ? r.left : EVERYWHERE.left,
    right: x ? r.right : EVERYWHERE.right,
    top: y ? r.top : EVERYWHERE.top,
    bottom: y ? r.bottom : EVERYWHERE.bottom,
  };
}

/** For a box that scrolls, how far back it can be scrolled; undefined for any other. */
function scrolled(el: Element, style: CSSStyleDeclaration): Area | undefined {
  if (ofPage(el) || !(scrolls(style.overflowX) || scrolls(style.overflowY))) return undefined;
  const r = el.getBoundingClientRect();
  const back = reachBack(el);
  return { ...EVERYWHERE, left: r.left - back.x, top: r.top - back.y };
}

const bothOf = (a: Area, b: Area): Area => ({
  left: Math.max(a.left, b.left),
  right: Math.min(a.right, b.right),
  top: Math.max(a.top, b.top),
  bottom: Math.min(a.bottom, b.bottom),
});

/** Where an element leaves its insides to be seen, within what was so around it. */
function clippedBy(el: Element, style: CSSStyleDeclaration, was: Clip): Clip {
  // A box that does both, one each way, has both kinds of edge.
  return [cutting(el, style), scrolled(el, style)].reduce<Clip>(
    (out, own) => (own ? bothOf(out ?? EVERYWHERE, own) : out),
    was,
  );
}

/** What is inside this element is drawn with. A box that scrolls cuts nothing a reader can get to. */
function within(el: Element, style: CSSStyleDeclaration, around: Around): Around {
  // What is placed out of the flow is not cut by the boxes of the flow it left.
  const loose = style.position === 'absolute' || style.position === 'fixed';
  const own = effectsOf(style);
  return {
    clip: clippedBy(el, style, loose ? undefined : around.clip),
    effects: own ? `${around.effects}[${own}]` : around.effects,
  };
}

/** A box a pixel or two high or wide that cuts all inside: text for a screen reader alone. */
const spoken = (el: Element, style: CSSStyleDeclaration) =>
  cuts(style.overflowX) &&
  cuts(style.overflowY) &&
  (el as HTMLElement).offsetWidth <= 2 &&
  (el as HTMLElement).offsetHeight <= 2;

const WORD = /\S+/g;

/** Each word of a text node where it stands, so that how the text is split into nodes does not count. */
function words(node: Text, set: string, around: Around, out: string[]) {
  const range = document.createRange();
  for (const match of node.data.matchAll(WORD)) {
    range.setStart(node, match.index);
    range.setEnd(node, match.index + match[0].length);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && !cutAway(r, around.clip));
    if (rects.length === 0) continue;
    const at = rects.map((r) => `${boxOf(r)}${cutTo(r, around.clip)}`).join(' ');
    out.push(`t ${match[0]} ${at} ${set}${around.effects}`);
  }
}

/** What the element itself draws or says. */
function own(el: Element, style: CSSStyleDeclaration, around: Around, going: Going) {
  const rect = el.getBoundingClientRect();
  const at = `${boxOf(rect)}${cutTo(rect, around.clip)}${around.effects}`;
  const said = semanticsOf(el);
  if (said) going.out.push(`s ${said} ${boxOf(rect)}`);
  if (style.visibility !== 'visible' || cutAway(rect, around.clip)) return;
  const paint = paintOf(el, style);
  if (paint && rect.width > 0 && rect.height > 0) going.out.push(`p ${at} ${paint}`);
  const picture = pictureOf(el, style);
  if (picture) going.out.push(`i ${at} ${picture}`);
  for (const pseudo of pseudoOf(el)) going.out.push(`${pseudo} ${at}`);
  for (const rule of going.interactions(el)) going.out.push(`h ${at} ${rule}`);
}

const SKIPPED = new Set(['head', 'script', 'style', 'template', 'noscript']);

function walk(el: Element, around: Around, going: Going) {
  if (SKIPPED.has(el.localName)) return;
  const style = getComputedStyle(el);
  if (style.display === 'none') return;
  own(el, style, around, going);
  // A drawing's insides are read with its picture.
  if (el.localName === 'svg') return;
  if (spoken(el, style)) return void going.out.push(`sr ${el.textContent.replace(/\s+/g, ' ').trim()}`);
  inner(el, style, within(el, style, around), going);
}

/** The element's children and its text. */
function inner(el: Element, style: CSSStyleDeclaration, inside: Around, going: Going) {
  const set = style.visibility === 'visible' ? textStyle(style) : undefined;
  for (const node of el.childNodes)
    if (node instanceof Element) walk(node, inside, going);
    else if (node instanceof Text && set !== undefined && node.data.trim()) words(node, set, inside, going.out);
}

const PICTURES_MS = 3000;

/** Waits for the pictures, which have no size before they are read; fails when one does not arrive.
    Not by `decode()`: in a frame that is not painted, as a hidden one is not, it never ends. */
export async function picturesReady(): Promise<void> {
  const waiting = [...document.images]
    .filter((image) => !image.complete)
    .map((image) => {
      // A lazy picture outside what is shown is never asked for.
      image.loading = 'eager';
      return new Promise((done) => {
        image.addEventListener('load', done, { once: true });
        image.addEventListener('error', done, { once: true });
      });
    });
  if (waiting.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise((_, fail) => (timer = setTimeout(() => fail(new Error('a picture is late')), PICTURES_MS)));
  await Promise.race([Promise.all(waiting), late]).finally(() => clearTimeout(timer));
}

/** The page on screen, in the order it is drawn in. */
export function seen(): string {
  const going: Going = { out: [], interactions: interactionStyles() };
  walk(document.documentElement, { clip: undefined, effects: '' }, going);
  return going.out.join('\n');
}
