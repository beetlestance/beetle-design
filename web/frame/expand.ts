/* A screen's markup with its components in place: `<bd-use>` expanded, `<bd-slot>` filled, and each
   element saying which component file it came from and which content object it reads. Plain DOM,
   shared by the runtime (render.ts) and the viewer, which reads a design the same way
   (features/design/drawn.ts). */
import { isDataPath } from '@beetle-design/contracts/data-path';

export class DesignError extends Error {}

/** The attribute that says which component file an expanded element came from. */
export const FILE = 'data-bd-file';

/** The `data` of the uses around an element, outermost first, space separated; none without one. */
export const DATA = 'data-bd-data';

export const chainOf = (el: Element): string[] => el.getAttribute(DATA)?.split(' ') ?? [];

export interface Source {
  components: Record<string, string>;
  screenPath: string;
  parse: (html: string) => Document;
  /** Reading rather than drawing: what cannot be placed is left out. */
  lenient?: boolean;
}

const DEEPEST = 8;
const MOST = 2000;

/** Only the runtime says where an element came from and what it reads. */
export function unstamp(root: Element) {
  for (const el of root.querySelectorAll(`[${FILE}], [${DATA}]`)) {
    el.removeAttribute(FILE);
    el.removeAttribute(DATA);
  }
}

/** A `<bd-slot>` directly in a `<bd-use>` is what goes into the slot; any other is the place. */
const fills = (el: Element) => el.localName === 'bd-slot' && el.parentElement?.localName === 'bd-use';

/** Puts what the use gives into the component's slots; a slot given nothing keeps its own content.
    What is moved keeps its stamps, so it reads what it would read where it is written. */
function fill(node: Element, use: Element) {
  const given = new Map(
    [...use.children].filter((c) => c.localName === 'bd-slot').map((c) => [c.getAttribute('name') ?? '', c]),
  );
  for (const place of node.querySelectorAll('bd-slot')) {
    if (fills(place)) continue;
    const from = given.get(place.getAttribute('name') ?? '') ?? place;
    place.replaceWith(...from.childNodes);
  }
}

function templateRoot({ components, screenPath, parse }: Source, name: string): Element {
  const source = Object.hasOwn(components, name) ? components[name] : undefined;
  if (source === undefined)
    throw new DesignError(
      `component "${name}" not found: components/${name}.html does not exist (used in ${screenPath})`,
    );
  const first = parse(source).querySelector('template')?.content.firstElementChild;
  if (!first || first.localName === 'bd-slot')
    throw new DesignError(`components/${name}.html has no <template> with an element`);
  return first;
}

function dataOf(use: Element): string[] {
  const data = use.getAttribute('data');
  if (data === null) return chainOf(use);
  if (!isDataPath(data)) throw new DesignError(`data="${data}" is not a content key such as menus.screens`);
  return [...chainOf(use), data];
}

/** The element a component's template holds, with the use's attributes as `data-prop-*`. */
function component(source: Source, use: Element): Element {
  const name = use.getAttribute('name') ?? '';
  const chain = dataOf(use).join(' ');
  const node = templateRoot(source, name).cloneNode(true) as Element;
  unstamp(node);
  for (const el of [node, ...node.querySelectorAll('*')]) {
    el.setAttribute(FILE, `components/${name}.html`);
    if (chain) el.setAttribute(DATA, chain);
  }
  fill(node, use);
  for (const a of use.attributes)
    if (!['name', 'data', FILE, DATA].includes(a.name)) node.setAttribute(`data-prop-${a.name}`, a.value);
  return node;
}

function place(source: Source, use: Element) {
  try {
    use.replaceWith(component(source, use));
  } catch (error) {
    if (!source.lenient || !(error instanceof DesignError)) throw error;
    use.remove();
  }
}

export function expand(source: Source, root: Element) {
  for (let pass = 0; pass < DEEPEST; pass += 1) {
    const uses = root.querySelectorAll('bd-use');
    if (uses.length === 0) return;
    if (uses.length > MOST) {
      if (source.lenient) return;
      throw new DesignError(`${source.screenPath} places more than ${MOST} components`);
    }
    // One given to a slot the component does not have is gone by now.
    for (const use of uses) if (root.contains(use)) place(source, use);
  }
  if (!source.lenient) throw new DesignError(`components nest more than ${DEEPEST} deep`);
}
