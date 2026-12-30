/* What can be seen of the page, so that two versions of a screen can be told apart by what a person
   would see: the picture and the words. Given as `<visible>:<guard>`, two fingerprints. `visible`
   lists all that draws: what paints and where, each word and how it is set, pictures, controls with
   their values. Equal ones are the same page. `guard` (seen-guard.ts) holds what a screenshot cannot
   settle; where it is equal the worker compares pixels, and where it is not the pages differ. Roles,
   labels, text for a screen reader alone, rules for hover and focus, the pointer, and markup that
   draws nothing (a wrapper, a class, an id) are not in it. Raise COMPARE_RUN
   (contracts/src/results.ts) when what is listed changes. */
import { Boxes } from './seen-boxes.js';
import { fingerprint } from './hash.js';
import { fetchNow } from './fetched.js';
import { readBoxes } from './seen-interactions.js';
import { paintOf, pseudoOf, textStyle } from './seen-paint.js';
import { pictureOf } from './seen-content.js';
import { guardLines, screen, shownIn, bothOf, type Area, type Guard, type Sight } from './seen-guard.js';

/** What an ancestor does to all that is inside it. */
interface Around extends Sight {
  /** What it cuts to; undefined where nothing is cut. */
  clip: Area | undefined;
  /** Opacity, filters, transforms, blending and the lines drawn under text. */
  effects: string;
}

interface Going {
  /** How many boxes that scroll have been walked into. */
  scrollers: number;
  x: number;
  y: number;
  out: { push: (line: string) => void };
  guard: Guard;
  range: Range;
  boxes: Boxes;
}

const round = (v: number) => Math.round(v);

const boxOf = (r: DOMRect, origin: Going) =>
  `${round(r.left + origin.x)},${round(r.top + origin.y)},${round(r.width)},${round(r.height)}`;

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
  let result = '';
  for (const [name, none] of EFFECTS) {
    const value = style.getPropertyValue(name);
    if (!value || value === none) continue;
    const colour = name === 'text-decoration-line' ? ` ${style.textDecorationColor} ${style.textDecorationStyle}` : '';
    result += `${result ? ';' : ''}${name}:${value}${colour}`;
  }
  return result;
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

// Share each box's layout and overflow reads between the fingerprint,
// clipping, screen reader text and screenshot eligibility checks.
function measure(el: Element, style: CSSStyleDeclaration) {
  const { overflowX, overflowY, visibility } = style;
  return {
    style,
    rect: el.getBoundingClientRect(),
    visible: visibility === 'visible',
    x: cuts(overflowX),
    y: cuts(overflowY),
    scroll: scrolls(overflowX) || scrolls(overflowY),
  };
}
type Box = ReturnType<typeof measure>;

function cutting({ rect, x, y }: Box, was: Clip): Clip {
  if (!x && !y) return was;
  return bothOf(was ?? EVERYWHERE, {
    left: x ? rect.left : EVERYWHERE.left,
    right: x ? rect.right : EVERYWHERE.right,
    top: y ? rect.top : EVERYWHERE.top,
    bottom: y ? rect.bottom : EVERYWHERE.bottom,
  });
}

/** Where an element leaves its insides to be seen, within what was so around it. */
function clippedBy(el: Element, box: Box, was: Clip): Clip {
  const clip = cutting(box, was);
  if (!box.scroll || ofPage(el)) return clip;
  const { rect } = box;
  const back = reachBack(el);
  return bothOf(clip ?? EVERYWHERE, { ...EVERYWHERE, left: rect.left - back.x, top: rect.top - back.y });
}

const overflows = (el: Element) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;

function within(el: Element, box: Box, around: Around, moving: boolean): Around {
  // What is placed out of the flow is not cut by the boxes of the flow it left, and what a box
  // scrolls into view is not lost to the boxes around it.
  const position = box.style.position;
  const loose = moving || position === 'absolute' || position === 'fixed';
  const own = effectsOf(box.style);
  return {
    clip: clippedBy(el, box, loose ? undefined : around.clip),
    effects: own ? `${around.effects}[${own}]` : around.effects,
    view: shownIn(el, box.style, box.rect, around.view),
    moves: around.moves || moving,
  };
}

/** A placed box a pixel or two high and wide that cuts all inside: text for a screen reader alone. */
const spoken = (el: Element, box: Box) =>
  box.x &&
  box.y &&
  box.style.position !== 'static' &&
  (el as HTMLElement).offsetWidth <= 2 &&
  (el as HTMLElement).offsetHeight <= 2;

const WORD = /\S+/g;

/** Each word of a text node where it stands, so that how the text is split into nodes does not count. */
function words(node: Text, set: string, around: Around, going: Going) {
  const { range, out } = going;
  for (const match of node.data.matchAll(WORD)) {
    range.setStart(node, match.index);
    range.setEnd(node, match.index + match[0].length);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && !cutAway(r, around.clip));
    if (rects.length === 0) continue;
    const at = rects.map((r) => `${boxOf(r, going)}${cutTo(r, around.clip)}`).join(' ');
    const line = `t ${match[0]} ${at} ${set}${around.effects}`;
    out.push(line);
    going.guard.keep(`w ${match[0]} ${at}`);
    going.guard.drawn(line, rects, around);
  }
}

/* A generated box can lie away from its element: placed, moved, pulled out by a margin, or a
   marker beside it. */
const ASIDE = /position:(absolute|fixed|relative|sticky)|transform:|margin:[^;]*-|^q::marker/;

/** What the element itself draws. A box that scrolls can hold its generated boxes out of view. */
function own(el: Element, { rect, style, visible }: Box, around: Around, moving: boolean, going: Going) {
  if (!visible || cutAway(rect, around.clip)) return;
  const at = `${boxOf(rect, going)}${cutTo(rect, around.clip)}${around.effects}`;
  const draw = (line: string) => {
    going.out.push(line);
    going.guard.drawn(line, [rect], around);
  };
  const paint = paintOf(style);
  if (paint && rect.width > 0 && rect.height > 0) draw(`p ${at} ${paint}`);
  const picture = pictureOf(el, style);
  if (picture) draw(`i ${at} ${picture}`);
  for (const pseudo of pseudoOf(el, style, going.boxes.generated.needed(el))) {
    const line = `${pseudo} ${at}`;
    draw(line);
    if (moving || ASIDE.test(pseudo)) going.guard.keep(line);
  }
}

const SKIPPED = new Set(['head', 'script', 'style', 'template', 'noscript']);

/** A drawing's insides are read with its picture; those of text for a screen reader are not seen. */
const opens = (el: Element, box: Box) => el.localName !== 'svg' && !spoken(el, box) && el.firstChild !== null;

/** How the boxes around cut what scrolls: its insides are listed as scrolling brings them. */
function cutScroller({ rect }: Box, { clip }: Around, going: Going) {
  const cut = cutTo(rect, clip);
  if (cut) going.out.push(`c ${boxOf(rect, going)}${cut}`);
}

const PLACED = new Set(['absolute', 'fixed', 'sticky']);

function walk(el: Element, around: Around, going: Going) {
  if (SKIPPED.has(el.localName)) return;
  if (going.boxes.hidden(el)) return;
  const style = getComputedStyle(el);
  if (style.display === 'none') return;
  const box = measure(el, style);
  const moving = box.scroll && overflows(el);
  own(el, box, around, moving, going);
  if (moving) cutScroller(box, around, going);
  const before = going.scrollers;
  if (moving) going.scrollers += 1;
  if (opens(el, box)) inner(el, box, within(el, box, around, moving), going);
  // What holds nothing that scrolls can lie over what does.
  if (PLACED.has(style.position) && going.scrollers === before) going.guard.cover(box.rect);
}

/** The element's children and its text. */
function inner(el: Element, { style, visible }: Box, inside: Around, going: Going) {
  if (!visible) {
    for (const child of el.children) walk(child, inside, going);
    return;
  }
  let set: string | undefined;
  for (const node of el.childNodes)
    if (node instanceof Element) walk(node, inside, going);
    else if (node instanceof Text && node.data.trim()) words(node, (set ??= textStyle(style)), inside, going);
}

const PICTURES_MS = 3000;

/** Waits for the pictures, which have no size before they are read; fails when one does not arrive.
    Not by `decode()`: in a frame that is not painted, as a hidden one is not, it never ends. */
export async function picturesReady(): Promise<void> {
  const waiting = [...document.images]
    .filter((image) => !image.complete)
    .map((image) => {
      // A lazy picture outside what is shown is never asked for.
      fetchNow(image);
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
export function seenHash(): string {
  if (
    [...document.images].some((image) => !image.naturalWidth) ||
    [...document.fonts].some((font) => font.status === 'error')
  )
    throw new Error('Incomplete drawing');

  const hash = fingerprint();
  let first = true;
  const out = {
    push(line: string) {
      if (!first) hash.append('\n');
      first = false;
      hash.append(line);
    },
  };
  const boxes = new Boxes();
  readBoxes(boxes);
  const guard = guardLines();
  const going: Going = {
    scrollers: 0,
    x: window.scrollX,
    y: window.scrollY,
    out,
    guard,
    boxes,
    range: document.createRange(),
  };
  const page = document.documentElement;
  const view = screen();
  const moves = page.scrollWidth > page.clientWidth || page.scrollHeight > page.clientHeight;
  walk(page, { clip: undefined, effects: '', view, moves }, going);
  return `${hash.value()}:${guard.value()}`;
}
