/* Which drawn element an address names. An element of the screen's own markup, or of slot content
   written there, is its file and `data-id`; one a component draws is the screen's file and the
   address of its use (`m1/title`). A list's copies (`id.0`, `id.1`) count as their source. Plain
   DOM, shared by the runtime and the viewer. */
import { FILE, ROOT, USE } from './expand.js';
import { anchorKey, type Anchor } from './protocol.js';

export const baseId = (el: Element) => (el.getAttribute('data-id') ?? '').split('.')[0] ?? '';

/** The row of its list an element is in, counted from 0: the outer list's, also inside a list in
    that row. */
export function rowIndex(el: Element): number | undefined {
  const at = /^[^.]*\.(\d+)/.exec(el.getAttribute('data-id') ?? '')?.[1];
  return at === undefined ? undefined : Number(at);
}

/** Whether an element is in a row of a list inside a list's row. */
const inInnerRow = (el: Element) => (el.getAttribute('data-id') ?? '').split('.').length > 2;

/** The nearest element with an id at or above this one that is not in an inner list's row: rows of
    those are not told apart, so what is kept with a row number is kept there. */
export function outerNamed(el: Element): Element | null {
  let at = el.closest('[data-id]');
  while (at && inInnerRow(at)) at = at.parentElement?.closest('[data-id]') ?? null;
  return at;
}

export function anchorFor(el: Element, screenPath: string): Anchor {
  const use = el.getAttribute(USE);
  if (use !== null) return { file: screenPath, id: `${use}/${baseId(el)}` };
  return { file: el.getAttribute(FILE) ?? screenPath, id: baseId(el) };
}

/** The uses whose place an element stands in, being their component's outermost element. */
const usesAt = (el: Element) => el.getAttribute(ROOT)?.split(' ') ?? [];

const push = (map: Map<string, Element[]>, key: string, el: Element) => {
  const list = map.get(key);
  if (list) list.push(el);
  else map.set(key, [el]);
};

/** Finds what anchors name under `root`. Besides its own address, a component's outermost element
    answers to its use's, so a comment made before the markup moved into the component stays on it;
    and an anchor made before uses had addresses (a component's file and an id) is the first use. */
export function finder(root: ParentNode, screenPath: string): (anchor: Anchor) => Element[] {
  const named = new Map<string, Element[]>();
  const uses = new Map<string, Element[]>();
  const files = new Map<string, Element[]>();
  for (const el of root.querySelectorAll('[data-id]')) {
    push(named, anchorKey(anchorFor(el, screenPath)), el);
    for (const use of usesAt(el)) push(uses, use, el);
    const file = el.getAttribute(FILE);
    if (file !== null && el.hasAttribute(USE)) push(files, anchorKey({ file, id: baseId(el) }), el);
  }
  return (anchor) => {
    const found = named.get(anchorKey(anchor)) ?? (anchor.file === screenPath ? uses.get(anchor.id) : undefined);
    if (found) return found;
    const all = files.get(anchorKey(anchor)) ?? [];
    return all.filter((el) => el.getAttribute(USE) === all[0]?.getAttribute(USE));
  };
}

/** Whether an element is the one an id of states.json or `data-opens` means. */
export const answersTo = (el: Element, screenPath: string, id: string) =>
  anchorFor(el, screenPath).id === id || usesAt(el).includes(id) || el.getAttribute('data-id') === id;

/** The element a state opens: by address; a plain id is the screen's own element, else a use's
    component, else the first element a component draws with it. */
export function openTargets(root: ParentNode, screenPath: string): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const el of root.querySelectorAll('[data-id]')) {
    const id = el.getAttribute('data-id');
    if (id === null || id.includes('.')) continue;
    ids.add(id);
    const anchor = anchorFor(el, screenPath);
    if (anchor.file === screenPath) ids.add(anchor.id);
    for (const use of usesAt(el)) ids.add(use);
  }
  return ids;
}

function openedBy(root: ParentNode, screenPath: string): (id: string) => Element | undefined {
  const maps = [new Map<string, Element>(), new Map<string, Element>(), new Map<string, Element>()] as const;
  const keep = (map: Map<string, Element>, id: string, el: Element) => map.has(id) || map.set(id, el);
  for (const el of root.querySelectorAll('[data-id]')) {
    const id = el.getAttribute('data-id') ?? '';
    if (id.includes('.')) continue;
    const anchor = anchorFor(el, screenPath);
    if (anchor.file === screenPath) keep(maps[0], anchor.id, el);
    for (const use of usesAt(el)) keep(maps[1], use, el);
    keep(maps[2], id, el);
  }
  return (id) => maps[0].get(id) ?? maps[1].get(id) ?? maps[2].get(id);
}

export const openTarget = (root: ParentNode, screenPath: string, id: string) => openedBy(root, screenPath)(id);

/** Reads the page once, for all of its triggers. */
export function triggers(root: ParentNode, screenPath: string, opens: readonly string[]) {
  const find = finder(root, screenPath);
  const target = openedBy(root, screenPath);
  return (trigger: Element): { element: Element; name: string } | undefined => {
    const id = trigger.getAttribute('data-opens') ?? '';
    const around = trigger.getAttribute(USE)?.split('/') ?? [];
    const near = around
      .map((_, i) => around.slice(0, around.length - i).join('/'))
      .flatMap((use) => find({ file: screenPath, id: `${use}/${id}` }))[0];
    const element = near ?? target(id);
    const name = element && [anchorFor(element, screenPath).id, ...usesAt(element)].find((a) => opens.includes(a));
    if (element && name !== undefined) return { element, name };
    // A state that lists a plain id opens the first element it means.
    const first = opens.includes(id) ? target(id) : undefined;
    return first && { element: first, name: id };
  };
}

/** What a trigger's `data-opens` means where it is: an element of its own use first, then of the
    uses around it, then of the screen. `name` is how the screen's states list it; undefined when
    none does. */
export const triggered = (root: ParentNode, screenPath: string, trigger: Element, opens: readonly string[]) =>
  triggers(root, screenPath, opens)(trigger);
