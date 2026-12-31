/* A screen's markup with its components in place: each `<ui-name>` expanded, its `<slot>`s filled with
   what says `slot="…"`, and each element saying which component file it came from and which content object it reads. Plain DOM,
   shared by the runtime (render.ts) and the viewer, which reads a design the same way
   (features/design/drawn.ts). */
import { attributesOf } from './attrs.js';
import {
  ATTR_PREFIX,
  drawnForKind,
  isFedProperty,
  KIND_ATTR,
  PROP_PREFIX,
  usedBy,
} from '@beetle-design/contracts/attributes';
import { isDataPath } from '@beetle-design/contracts/data-path';
import { DesignError } from './error.js';
import { feed, fillFromUse, FROM, fromOf, fromUse, ownIds, type Fed } from './fill.js';

export { DesignError };

/** The attribute that says which component file an expanded element came from. */
export const FILE = 'data-bd-file';

/** The `data` of the uses around an element, outermost first, space separated; none without one. */
export const DATA = 'data-bd-data';

/** The address of the use that drew an element, `m1` or `panel/menu`: the `data-id` of each use
    from the screen inwards. None for what the screen writes, or under a use without an id. */
export const USE = 'data-bd-use';

/** On a component's outermost element: the addresses of the uses it stands in place of. */
export const ROOT = 'data-bd-root';

const STAMPS = [FILE, DATA, USE, ROOT, FROM];

export const chainOf = (el: Element): string[] => el.getAttribute(DATA)?.split(' ') ?? [];

export interface Source {
  components: Record<string, string>;
  screenPath: string;
  parse: (html: string) => ParentNode;
  /** Reading rather than drawing: what cannot be placed is left out. */
  lenient?: boolean;
  /** How many components may be at one depth. */
  most?: number;
}

const DEEPEST = 8;
const MOST = 2000;

/** Only the runtime says where an element came from and what it reads. */
export function unstamp(root: Element) {
  for (const el of root.querySelectorAll(STAMPS.map((stamp) => `[${stamp}]`).join(', ')))
    for (const stamp of STAMPS) el.removeAttribute(stamp);
}

/** A slot without a name only holds what goes into another one; the runtime takes it away. */
const isWrapper = (el: Element) => el.localName === 'slot' && !el.hasAttribute('name');

/** The space between two things given to one slot, which stays between them. */
const spaceBefore = (node: ChildNode | null): Node[] =>
  node?.nodeType === 3 && !node.textContent?.trim() ? [node.cloneNode()] : [];

/** What the use gives, by the slot each thing says. */
function givenBy(use: Element): Map<string, Node[]> {
  const given = new Map<string, Node[]>();
  for (const child of use.children) {
    const name = child.getAttribute('slot');
    if (name === null) continue;
    const before = given.get(name);
    const nodes = before ? [...before, ...spaceBefore(child.previousSibling)] : [];
    child.removeAttribute('slot');
    given.set(name, [...nodes, ...(isWrapper(child) ? child.childNodes : [child])]);
  }
  return given;
}

/** Puts what the use gives into the component's slots; a slot given nothing keeps its own content.
    What is moved keeps its stamps, so it reads what it would read where it is written. A slot that
    itself says `slot` passes what it holds on to the component around it. */
function fill(node: Element, use: Element) {
  const given = givenBy(use);
  for (const place of node.querySelectorAll('slot[name]')) {
    const held = given.get(place.getAttribute('name') ?? '') ?? [...place.childNodes];
    const onto = place.getAttribute('slot');
    if (onto === null) place.replaceWith(...held);
    else {
      const wrapper = place.ownerDocument.createElement('slot');
      wrapper.setAttribute('slot', onto);
      wrapper.append(...held);
      place.replaceWith(wrapper);
    }
  }
}

function templateRoot({ components, screenPath, parse }: Source, name: string): Element {
  const source = Object.hasOwn(components, name) ? components[name] : undefined;
  if (source === undefined)
    throw new DesignError(
      `component "${name}" not found: components/${name}.html does not exist (used in ${screenPath})`,
    );
  const first = parse(source).querySelector('template')?.content.firstElementChild;
  if (!first || first.localName === 'slot')
    throw new DesignError(`components/${name}.html has no <template> with an element`);
  return first;
}

function dataOf(use: Element): string[] {
  const data = use.getAttribute('data');
  if (data === null) return chainOf(use);
  if (!isDataPath(data)) throw new DesignError(`data="${data}" is not a content key such as menus.screens`);
  return [...chainOf(use), data];
}

/** A use's own address: its `data-id` after that of the component it is written in. */
function addressOf(use: Element): string | undefined {
  const id = use.getAttribute('data-id');
  if (!id) return undefined;
  if (!use.hasAttribute(FILE)) return id;
  const around = use.getAttribute(USE);
  return around === null ? undefined : `${around}/${id}`;
}

/** Stamps what a use draws, `own`; its outermost element, the first, also stands for the use. */
function stamp(own: readonly Element[], use: Element, file: string) {
  const chain = dataOf(use).join(' ');
  const address = addressOf(use);
  for (const el of own) {
    el.setAttribute(FILE, file);
    if (chain) el.setAttribute(DATA, chain);
    if (address !== undefined) el.setAttribute(USE, address);
  }
  const stands = [use.getAttribute(ROOT), address].filter(Boolean).join(' ');
  if (stands) own[0]?.setAttribute(ROOT, stands);
}

/** What a use says to the component, not to the runtime. */
export const isProperty = (name: string) =>
  !['data', 'slot', ...STAMPS].includes(name) && !name.startsWith(ATTR_PREFIX);

/** Every element under `root` that places a component. */
export const usesIn = (root: ParentNode): Element[] =>
  [...root.querySelectorAll('*')].filter((el) => usedBy(el.localName) !== undefined);

/** Takes out what is for another kind than this (`data-kind`), and the attribute itself. */
function keepKind(node: Element, kind: string | null) {
  for (const el of node.querySelectorAll(`[${KIND_ATTR}]`))
    if (drawnForKind(el.getAttribute(KIND_ATTR), kind)) el.removeAttribute(KIND_ATTR);
    else el.remove();
  node.removeAttribute(KIND_ATTR);
}

/** By a parsed template's element, what each kind of it is drawn from. */
const kinds = new WeakMap<Element, Map<string | null, Element>>();

/** The element of a component's template as a use of this kind draws it, made once and shared: take
    clones from it. A set of icons in one file is far larger than the one icon a use draws. */
function ofKind(template: Element, kind: string | null): Element {
  const known = kinds.get(template) ?? new Map<string | null, Element>();
  kinds.set(template, known);
  const found = known.get(kind);
  if (found) return found;
  const node = template.cloneNode(true) as Element;
  unstamp(node);
  keepKind(node, kind);
  known.set(kind, node);
  return node;
}

/** What a use has to do in the element of one kind, found once for all of them: which of its
    elements read a property, by their place, and whether any has a slot or an id. */
interface Needs {
  reads: number[];
  slots: boolean;
  ids: boolean;
}
const needs = new WeakMap<Element, Needs>();

function needsOf(made: Element): Needs {
  const known = needs.get(made);
  if (known) return known;
  const all = [made, ...made.querySelectorAll('*')];
  const found = {
    reads: all.flatMap((el, i) => (fromUse(el).length ? [i] : [])),
    slots: made.querySelector('slot') !== null,
    ids: all.some((el) => el.hasAttribute('id')),
  };
  needs.set(made, found);
  return found;
}

/** How many lists' rows an element is in. */
function listsAround(el: Element): number {
  let around = 0;
  for (let at = el.parentElement?.closest('[data-each]'); at; at = at.parentElement?.closest('[data-each]'))
    around += 1;
  return around;
}

/** The properties a use takes from content (`data-attr-<property>="key"`), each read where the use
    is written, or where the use that handed it on is. */
function fedBy(use: Element): Map<string, Fed> {
  const fed = new Map<string, Fed>();
  const from = fromOf(use);
  for (const { name, value } of attributesOf(use)) {
    if (!name.startsWith(ATTR_PREFIX) || value.startsWith(PROP_PREFIX)) continue;
    const prop = name.slice(ATTR_PREFIX.length);
    if (!isFedProperty(prop)) throw new DesignError(`${name} on <${use.localName}> cannot be filled from content`);
    const handed = from[prop];
    const where = handed
      ? { chain: handed[0].split(' ').filter(Boolean), rows: handed[1] }
      : { chain: chainOf(use), rows: listsAround(use) };
    fed.set(prop, { key: value, ...where });
  }
  return fed;
}

/** What the use says arrives on the component's element as `data-prop-*`. */
function arrive(node: Element, use: Element, fed: ReadonlyMap<string, Fed>) {
  for (const a of attributesOf(use))
    if (isProperty(a.name) && !fed.has(a.name)) node.setAttribute(`data-prop-${a.name}`, a.value);
  // On a use it would be read as a property of that use, which only the component itself is.
  if (usedBy(node.localName) === undefined) for (const [prop, from] of fed) feed(node, `data-prop-${prop}`, from);
}

/** The element a component's template holds, with the use's attributes as `data-prop-*`, its own
    ids, and what its `data-attr-*` take from the use. */
function component(source: Source, use: Element, ids: Set<string>): Element {
  const name = usedBy(use.localName) ?? '';
  const made = ofKind(templateRoot(source, name), use.getAttribute('kind'));
  const node = made.cloneNode(true) as Element;
  const { reads, slots, ids: named } = needsOf(made);
  // Its template as written, before anything is put into its slots.
  const own = [node, ...node.querySelectorAll('*')];
  if (named) ownIds(own, ids);
  const fed = fedBy(use);
  for (const i of reads) fillFromUse(own[i] as Element, use, fed);
  stamp(own, use, `components/${name}.html`);
  if (slots) fill(node, use);
  arrive(node, use, fed);
  return node;
}

function place(source: Source, use: Element, ids: Set<string>) {
  try {
    use.replaceWith(component(source, use, ids));
  } catch (error) {
    if (!source.lenient || !(error instanceof DesignError)) throw error;
    use.remove();
  }
}

/** Puts every component of the markup in place, and takes the slots that only held things away. */
export function expand(source: Source, root: Element) {
  placeAll(source, root);
  for (const slot of root.querySelectorAll('slot')) slot.replaceWith(...slot.childNodes);
}

function placeAll(source: Source, root: Element) {
  const { most = MOST } = source;
  const ids = new Set([...root.querySelectorAll('[id]')].map((el) => el.id));
  for (let pass = 0; pass < DEEPEST; pass += 1) {
    const uses = usesIn(root);
    if (uses.length === 0) return;
    if (uses.length > most) {
      if (source.lenient) return;
      throw new DesignError(`${source.screenPath} places more than ${most} components`);
    }
    // One given to a slot the component does not have is gone by now.
    for (const use of uses) if (root.contains(use)) place(source, use, ids);
  }
  if (!source.lenient) throw new DesignError(`components nest more than ${DEEPEST} deep`);
}
