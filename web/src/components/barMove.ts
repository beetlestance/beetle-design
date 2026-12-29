/* A bar whose size changes for a press (a group of controls opens in it, Show labels): what it
   holds is laid out at once as it will be, and each control goes there from where it stood, while
   the bar's surface grows or shrinks behind them. Nothing is stretched or cut. A shortcut switches
   at once, and nothing moves with reduced motion (motion.tsx). */
import { animate } from 'motion/mini';
import { atOnce, EASE, seconds, shift } from './motion.js';
import { travel } from './travel.js';

type Boxes = Map<Element, DOMRect>;

const BARS = '.rv-path, .rv-bar, .rv-dock-zone > .rv-dock';
/** What stands under the top bar, and moves with its names. */
const UNDER = '.rv-comments, .dz-rail, .mx-panel, .ck-detail';
/** The screenshots of a Review and the Matrix, which start lower or higher with the names. */
const BOARDS = '.rv-stage > :is(.rv-single, .rv-pair, .dz-fit) > *, .mx-main';
/** Its icon stays in its middle; anything else starts at its left. */
const CENTRED = '.icon-btn, .is-icon, .sw';
const OURS = '.bar-surface, .bar-strip, .bar-gone, [popover]';
/** How long after a press what it asked for may still be drawn. */
const WITHIN = 600;

/** A press: where everything in one bar was, and in what. */
interface Before {
  boxes: Boxes;
  parents: Map<Element, Element>;
  named: boolean;
}

interface Move {
  /** The press it is for. */
  press: Before;
  from: Boxes;
  to: Boxes;
  surface: HTMLElement;
  end: () => void;
}

const moving = new WeakMap<Element, Move>();
/** Whether names stand under the bar; the path has none. */
const named = (bar: Element) => document.documentElement.dataset.labels === 'on' && !bar.matches('.rv-path');
/** What comes waits for the rest to make it room, and names go before theirs is taken. */
const COMES = { opacity: ['0', '0', '1'] };
const GOES = { opacity: ['1', '0', '0'] };
const surfaceOf = (node: Element) => node.querySelector(':scope > .bar-surface');

/** Every element of the bar with its box, a surface on its way being the box of what it stands for. */
function boxesOf(bar: Element): Boxes {
  const all = [bar, ...bar.querySelectorAll('*:not(svg *)')].filter((one) => !one.closest(OURS));
  return new Map(all.map((one) => [one, (surfaceOf(one) ?? one).getBoundingClientRect()]));
}

const lookAt = (bar: Element): Before => ({
  boxes: boxesOf(bar),
  parents: new Map([...bar.querySelectorAll('*')].map((one) => [one, one.parentElement as Element])),
  named: named(bar),
});

const between = (a: DOMRect, b: DOMRect, left: number) =>
  new DOMRect(
    b.x + (a.x - b.x) * left,
    b.y + (a.y - b.y) * left,
    b.width + (a.width - b.width) * left,
    b.height + (a.height - b.height) * left,
  );

/** Where a move under way has brought everything, though its bar is laid out anew by now. */
function midway({ from, to, surface }: Move, bar: Element): Boxes {
  const [a, b] = [from.get(bar) as DOMRect, to.get(bar) as DOMRect];
  const at = surface.getBoundingClientRect();
  const [size, now] =
    Math.abs(a.width - b.width) > 0.5 ? (['width', at.width] as const) : (['height', at.height] as const);
  const left = Math.abs(a[size] - b[size]) > 0.5 ? (now - b[size]) / (a[size] - b[size]) : 0;
  return new Map([...to].map(([one, box]) => [one, between(from.get(one) ?? box, box, left)]));
}

const differs = (a: DOMRect, b: DOMRect) =>
  [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height].some((d) => Math.abs(d) > 0.5);

const filled = (node: Element) => !/, 0\)$|^transparent$/.test(getComputedStyle(node).backgroundColor);

/** One bar's move: what it puts on the page and sets, and takes off again. */
class Moving {
  private undo: (() => void)[] = [];
  constructor(
    private bar: HTMLElement,
    private from: Before,
    private to: Boxes,
  ) {}

  private run(node: HTMLElement | SVGElement, frames: Record<string, string[]>, time: 'move' | 'short' = 'move') {
    const controls = animate(node, frames, { duration: seconds(time), ease: [...EASE] });
    this.undo.push(() => {
      controls.cancel();
      for (const property of Object.keys(frames)) node.style.removeProperty(property);
    });
    return controls;
  }

  private mark(node: HTMLElement, name: string) {
    node.classList.add(name);
    this.undo.push(() => {
      // Its own colours come back at once, not by the transition a button has.
      node.classList.add('is-settled');
      node.classList.remove(name);
      void getComputedStyle(node).backgroundColor;
      node.classList.remove('is-settled');
    });
  }

  private put(into: Element, node: HTMLElement) {
    node.inert = true;
    node.setAttribute('aria-hidden', 'true');
    into.append(node);
    this.undo.push(() => node.remove());
    return node;
  }

  /** The box of `node`, drawn by an element of its own that goes from the old box to the new. */
  private surface(node: HTMLElement, at: [number, number]) {
    const from = this.from.boxes.get(node) as DOMRect;
    const to = this.to.get(node) as DOMRect;
    const { backgroundColor, backgroundImage, borderRadius, boxShadow } = getComputedStyle(node);
    const surface = document.createElement('i');
    surface.className = 'bar-surface';
    Object.assign(surface.style, { backgroundColor, backgroundImage, borderRadius, boxShadow });
    this.mark(node, 'is-moving');
    const controls = this.run(this.put(node, surface), {
      left: [`${from.x - to.x - at[0]}px`, '0px'],
      top: [`${from.y - to.y - at[1]}px`, '0px'],
      width: [`${from.width}px`, `${to.width}px`],
      height: [`${from.height}px`, `${to.height}px`],
    });
    return { surface, controls };
  }

  /** The strip under the names, as wide as the bar is by then; it slides out, or back in. */
  private strip(from: DOMRect, to: DOMRect) {
    const [was, is] = [this.from.named, named(this.bar)];
    if (!was && !is) return;
    const strip = document.createElement('i');
    strip.className = 'bar-strip';
    const out = ['0', '0px -24px'] as const;
    const there = ['1', '0px 0px'] as const;
    const [first, last] = [was ? there : out, is ? there : out];
    this.run(this.put(this.bar, strip), {
      left: [`${from.x - to.x}px`, '0px'],
      width: [`${from.width}px`, `${to.width}px`],
      ...(was === is ? {} : { opacity: [first[0], last[0]], translate: [first[1], last[1]] }),
    });
  }

  private names() {
    const is = named(this.bar);
    if (this.from.named === is) return;
    if (!is) this.mark(this.bar, 'is-unnaming');
    for (const name of this.bar.querySelectorAll<HTMLElement>('.short-label')) this.run(name, is ? COMES : GOES);
  }

  /** The mark of a chosen control that grew with it, about the control's middle. */
  private marked(control: Element) {
    const mark = control.querySelector<HTMLElement>(':scope > .mv-mark');
    const [from, to] = [mark && this.from.boxes.get(mark), mark && this.to.get(mark)];
    if (!mark || !from || !to || Math.abs(from.width - to.width) < 0.5) return;
    this.run(mark, {
      width: [`${from.width}px`, `${to.width}px`],
      translate: [`${(to.width - from.width) / 2}px 0px`, '0px 0px'],
    });
  }

  /** How far `node` stood from where it is now, by its middle or its left. */
  private far(node: Element, centred: boolean): [number, number] {
    const from = this.from.boxes.get(node) as DOMRect;
    const to = this.to.get(node) as DOMRect;
    const half = centred ? 0.5 : 0;
    return [from.x + from.width * half - to.x - to.width * half, from.y + from.height * half - to.y - to.height * half];
  }

  /** One element from its old place; `at` is how far what holds it is moved already. */
  private shift(node: HTMLElement | SVGElement, far: [number, number], at: [number, number]) {
    const [x, y] = [far[0] - at[0], far[1] - at[1]];
    if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) this.run(node, { translate: [`${x}px ${y}px`, '0px 0px'] });
  }

  /** A button; a filled one that is as wide as its name grows to it round its icon. An icon button's
      circle is round the icon with its name as without. */
  private control(node: HTMLElement, at: [number, number]) {
    const far = this.far(node, node.matches(CENTRED));
    const grown = Math.abs((this.from.boxes.get(node) as DOMRect).width - (this.to.get(node) as DOMRect).width) > 0.5;
    if (!grown || node.matches('.icon-btn') || !filled(node)) {
      this.shift(node, far, at);
      return this.marked(node);
    }
    this.surface(node, at);
    for (const child of [...node.children])
      if (!child.matches(OURS)) this.shift(child as HTMLElement | SVGElement, far, at);
  }

  private child(node: HTMLElement, at: [number, number]) {
    const { display } = getComputedStyle(node);
    if (display === 'none' || node.matches(OURS)) return;
    if (display === 'contents') return this.inside(node, at);
    const from = this.from.boxes.get(node);
    if (!from?.width) return void this.run(node, COMES);
    if (node.matches('button, a, select')) {
      return this.control(node, at);
    }
    if (node.childElementCount && filled(node)) {
      this.surface(node, at);
      return this.inside(node, at);
    }
    const far = this.far(node, false);
    this.shift(node, far, at);
    this.inside(node, far);
  }

  private inside(node: Element, at: [number, number]) {
    for (const child of [...node.children]) if (child instanceof HTMLElement) this.child(child, at);
  }

  /** What the change took out of the bar goes from where it stood. */
  private gone() {
    for (const [node, box] of this.from.boxes) {
      const parent = this.from.parents.get(node);
      if (
        node.isConnected ||
        !(node instanceof HTMLElement) ||
        node.matches('.mv-mark') ||
        !parent?.isConnected ||
        !box.width
      )
        continue;
      const copy = node.cloneNode(true) as HTMLElement;
      copy.classList.add('bar-gone');
      Object.assign(copy.style, { width: `${box.width}px`, height: `${box.height}px` });
      const at = this.put(parent, copy).getBoundingClientRect();
      Object.assign(copy.style, { left: `${box.x - at.x}px`, top: `${box.y - at.y}px` });
      this.run(copy, GOES, 'short');
    }
  }

  start(press: Before): Move {
    const from = this.from.boxes.get(this.bar) as DOMRect;
    const to = this.to.get(this.bar) as DOMRect;
    // A press's own colours are read as they will be, not on their way.
    this.bar.classList.add('is-settled');
    this.mark(this.bar, 'is-moving-bar');
    this.strip(from, to);
    const { surface, controls } = this.surface(this.bar, [0, 0]);
    this.names();
    this.inside(this.bar, [0, 0]);
    this.gone();
    this.bar.classList.remove('is-settled');
    const end = () => {
      if (moving.get(this.bar)?.surface !== surface) return;
      moving.delete(this.bar);
      for (const undo of this.undo) undo();
    };
    void controls.then(end);
    return { press, from: this.from.boxes, to: this.to, surface, end };
  }
}

/** Still in its bounds: a bar wider than its room scrolls, and stays as it is. */
const fits = (bar: HTMLElement) => bar.scrollWidth <= bar.clientWidth + 1 || named(bar);

const held = (bar: HTMLElement) => atOnce() || !bar.isConnected || bar.matches('.is-gliding, [inert] *');

/** Whether the bar was laid out anew since. */
function changed(bar: HTMLElement, before: Before): boolean {
  const [was, is] = [before.boxes.get(bar), bar.getBoundingClientRect()];
  return was !== undefined && is.width > 0 && (differs(was, is) || before.named !== named(bar));
}

function follow(bar: HTMLElement, before: Before) {
  if (held(bar) || !changed(bar, before)) return;
  const under = moving.get(bar);
  const from = { ...before, ...(under?.press === before ? { boxes: midway(under, bar) } : {}) };
  under?.end();
  if (!fits(bar)) return;
  // The next change for the same press starts from here.
  Object.assign(before, lookAt(bar));
  moving.set(bar, new Moving(bar, from, before.boxes).start(before));
}

let watch: ResizeObserver | undefined;
let pressedAt = 0;
addEventListener(
  'click',
  () => {
    watch?.disconnect();
    pressedAt = performance.now();
    const before = new Map<Element, Before>();
    for (const bar of document.querySelectorAll(BARS))
      if (!bar.closest('[inert], .is-gliding, .is-leaving')) before.set(bar, lookAt(bar));
    // Told of a new size before it is painted.
    watch = new ResizeObserver((entries) => {
      if (performance.now() - pressedAt > WITHIN) return watch?.disconnect();
      for (const { target } of entries) follow(target as HTMLElement, before.get(target) as Before);
    });
    for (const bar of before.keys()) watch.observe(bar, { box: 'border-box' });
  },
  { capture: true },
);

/** A board from the box it had to the one it has now, by transform alone, as a design's goes
    (`useBoardGlide`). The Matrix only moves: its pictures keep their size. */
function glide(board: HTMLElement, from: DOMRect) {
  const to = board.getBoundingClientRect();
  if (!to.width || !differs(from, to)) return;
  const size = board.matches('.mx-main') ? '' : ` scale(${from.width / to.width}, ${from.height / to.height})`;
  const start = `translate(${from.x - to.x}px, ${from.y - to.y}px)${size}`;
  board.style.transformOrigin = '0 0';
  void animate(board, { transform: [start, 'none'] }, { duration: seconds('move'), ease: [...EASE] }).then(() => {
    board.style.removeProperty('transform');
    board.style.removeProperty('transform-origin');
  });
}

/** The elements of the view on show, each with where it stands. */
const placesOf = (which: string) =>
  [...document.querySelectorAll<HTMLElement>(which)]
    .filter((one) => !one.closest('[inert], .is-leaving'))
    .map((node) => ({ node, box: node.getBoundingClientRect() }));

/** Turns Show labels on or off: the bars follow by themselves, and what stands under them goes to
    its new place. */
export function moveNames(on: boolean, update: () => void): void {
  const under = placesOf(UNDER);
  const boards = placesOf(BOARDS);
  if (on) document.documentElement.dataset.labels = 'on';
  else delete document.documentElement.dataset.labels;
  shift(update);
  if (atOnce()) return;
  for (const { node, box } of under) travel(node, box, { duration: seconds('move'), ease: EASE });
  for (const { node, box } of boards) glide(node, box);
}
