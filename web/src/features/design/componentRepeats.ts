/* The same structure written again: list and table rows side by side, and any other block in three
   places or more. The same elements with the same classes in the same order, whatever their words,
   ids, content keys and states. Only the largest is said, not what is inside it. */
import { isMarker, spotOf, type Read, type Spot } from './componentFiles.js';
import { hasLook, type Rules } from './componentLooks.js';

/** Places a block stands in before it is said. */
const PLACES = 3;
/** Elements a block has at least, itself included. */
const SIZE = 3;

interface Node {
  el: Element;
  read: Read;
  /** Elements in it, itself included; a slot is a place, not an element. */
  size: number;
  /** Elements that are neither a use nor hold only words. */
  boxes: number;
  words: number;
  looks: boolean;
  shape: number;
}

export interface Block {
  spots: Spot[];
  /** How many elements one of them is. */
  size: number;
  /** Elements side by side in one list, to be written once. */
  siblings: boolean;
  /** The component whose open slot each one fills, or is. */
  fills: string | undefined;
}

export interface Rows {
  file: Read['file'];
  spots: Spot[];
}

/** What tells an element from another, without what is in it. */
function shapeOf(el: Element): string {
  const each = el.hasAttribute('data-each') ? ' each' : '';
  if (el.localName === 'svg')
    return `svg ${[...el.querySelectorAll('*')].map((c) => `${c.localName} ${c.getAttribute('d') ?? ''}`).join()}`;
  if (el.localName === 'bd-use' || el.localName === 'bd-slot') return `${el.localName} ${el.getAttribute('name')}`;
  // `is-` classes are states of one look.
  const classes = [...el.classList].filter((c) => !c.startsWith('is-')).sort();
  return `${el.localName} ${classes.join('.')} ${el.getAttribute('type')} ${el.getAttribute('role')}${each}`;
}

const isWords = (el: Element) =>
  el.localName === 'bd-t' || (el.children.length === 0 && el.classList.length === 0 && el.hasAttribute('data-k'));

interface Reading {
  rules: Rules;
  shapes: Map<string, number>;
  nodes: Map<Element, Node>;
}

/** Counts what is inside into what is around it; answers its shape. */
function add(around: Node, inside: Node): number {
  around.size += inside.size;
  around.boxes += inside.boxes;
  around.words += inside.words;
  around.looks ||= inside.looks;
  return inside.shape;
}

/** The node of an element's tree, with the number that stands for its shape. */
function walk(r: Reading, el: Element, read: Read): Node {
  const slot = el.localName === 'bd-slot';
  const words = isWords(el);
  const box = !slot && !words && el.localName !== 'bd-use';
  const node: Node = {
    el,
    read,
    size: slot ? 0 : 1,
    boxes: box ? 1 : 0,
    words: words ? 1 : 0,
    looks: hasLook(el, r.rules),
    shape: 0,
  };
  const inner = el.localName === 'svg' ? [] : [...el.children].filter((child) => !isMarker(child));
  const shapes = inner.map((child) => add(node, walk(r, child, read)));
  const key = `${shapeOf(el)}(${shapes.join()})`;
  node.shape = r.shapes.get(key) ?? r.shapes.size;
  r.shapes.set(key, node.shape);
  r.nodes.set(el, node);
  return node;
}

/** Layout around uses is a screen's own; a look, or words in a box, is a structure. */
const structure = ({ looks, boxes, words }: Node) => looks || (boxes > 0 && words > 1);

/** A row: its own element, or a use of a component that is one. */
function isRow({ el }: Node, rowComponents: ReadonlySet<string>): boolean {
  if (el.localName === 'li' || el.localName === 'tr') return true;
  return el.localName === 'bd-use' && rowComponents.has(el.getAttribute('name') ?? '');
}

/** The rows of one list that are written more than once. Those for different states take each
    other's place, so they are not side by side. */
function besideIn(parent: Element, nodes: Map<Element, Node>, rows: ReadonlySet<string>): Node[] {
  const alike = new Map<string, Node[]>();
  for (const el of parent.children) {
    const node = nodes.get(el);
    if (!node || !isRow(node, rows)) continue;
    const key = `${node.shape} ${el.getAttribute('data-when') ?? ''}`;
    alike.set(key, [...(alike.get(key) ?? []), node]);
  }
  return [...alike.values()].filter((group) => group.length > 1).flat();
}

function cover(el: Element, said: WeakSet<Element>) {
  said.add(el);
  for (const inner of el.querySelectorAll('*')) said.add(inner);
}

/** One entry for each file that writes rows out one by one. */
function rowsIn(r: Reading, rows: ReadonlySet<string>, said: WeakSet<Element>): Rows[] {
  const byRead = new Map<Read, Spot[]>();
  const parents = new Set([...r.nodes.keys()].flatMap((el) => el.parentNode ?? []));
  for (const parent of parents) {
    for (const node of besideIn(parent as Element, r.nodes, rows)) {
      if (node.read.component || said.has(node.el)) continue;
      const spots = byRead.get(node.read) ?? [];
      byRead.set(node.read, spots);
      spots.push(spotOf(node.el, node.read.file));
      cover(node.el, said);
    }
  }
  return [...byRead].map(([{ file }, spots]) => ({ file, spots }));
}

/** The one component whose slot every one of them fills, or is itself a use of. */
function filled(nodes: Node[]): string | undefined {
  const names = new Set(
    nodes.map(({ el }) => {
      if (el.localName === 'bd-use') return el.getAttribute('name') ?? '';
      const slot = el.parentElement;
      const use = slot?.localName === 'bd-slot' ? slot.parentElement : null;
      return use?.localName === 'bd-use' ? (use.getAttribute('name') ?? '') : '';
    }),
  );
  const [only = ''] = names;
  return names.size === 1 && only ? only : undefined;
}

const oneComponent = (nodes: Node[]) =>
  nodes[0]?.read.component === true && nodes.every((n) => n.read === nodes[0]?.read);

/** Layout only: a plain box around one element, a page's `<main>` or a screen's outermost box.
    What is inside them is looked at. */
function lays({ el, read }: Node, rules: Rules): boolean {
  if (hasLook(el, rules)) return false;
  const outermost = 'screen' in read.file && read.roots.includes(el);
  return el.children.length === 1 || el.localName === 'main' || outermost;
}

/** A reported control, or the label around one and its words: a block that adds nothing to it. */
function onlyControl(el: Element, reported: WeakSet<Element>): boolean {
  if (reported.has(el)) return true;
  if (el.localName !== 'label' || el.querySelector('bd-use')) return false;
  const controls = [...el.querySelectorAll('button, a, input, select, textarea')];
  return controls.length === 1 && reported.has(controls[0] as Element);
}

/** What other warnings say already: elements, and the controls among them. */
export interface Said {
  said: WeakSet<Element>;
  reported: WeakSet<Element>;
}

function blockOf(nodes: Node[], rules: Rules, { said, reported }: Said): Block | undefined {
  const left = nodes.filter((n) => !said.has(n.el) && !onlyControl(n.el, reported));
  const first = left[0];
  if (!first || left.length < PLACES) return undefined;
  if (!structure(first) || lays(first, rules) || oneComponent(left)) return undefined;
  const parents = new Set(left.map((n) => n.el.parentNode));
  return {
    spots: left.map((n) => spotOf(n.el, n.read.file)),
    size: first.size,
    siblings: parents.size * 2 <= left.length,
    fills: filled(left),
  };
}

/** Largest first, so that what is inside one is not said again; then the most written first. */
function blocksIn(r: Reading, already: Said): Block[] {
  const groups = new Map<number, Node[]>();
  for (const node of r.nodes.values()) {
    if (node.size < SIZE || node.el.localName === 'bd-slot') continue;
    const group = groups.get(node.shape);
    if (group) group.push(node);
    else groups.set(node.shape, [node]);
  }
  const sizes = [...groups.values()].filter((g) => g.length >= PLACES);
  sizes.sort((a, b) => (b[0] as Node).size - (a[0] as Node).size || b.length - a.length);
  const out: Block[] = [];
  for (const nodes of sizes) {
    const found = blockOf(nodes, r.rules, already);
    if (found) out.push(found);
    // A control's own block is not said again by what is inside it either.
    for (const { el } of nodes) if (found || onlyControl(el, already.reported)) cover(el, already.said);
  }
  return out.sort((a, b) => b.spots.length - a.spots.length || b.size - a.size);
}

/** `rows` names the components that are a row. */
export function repeatsIn(reads: Read[], rules: Rules, rows: ReadonlySet<string>, already: Said) {
  const r: Reading = { rules, shapes: new Map(), nodes: new Map() };
  for (const read of reads) for (const el of read.roots) walk(r, el, read);
  const written = rowsIn(r, rows, already.said);
  return { rows: written.sort((a, b) => b.spots.length - a.spots.length), blocks: blocksIn(r, already) };
}
