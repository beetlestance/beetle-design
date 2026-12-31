/* What differs per use of a component: an attribute filled from the content or from the use
   (`data-attr-*`), and ids the component's own elements refer to, which each further use gets as
   its own. Plain DOM. */
import {
  ATTR_PREFIX,
  emptyRemoves,
  fillValueProblem,
  isBooleanAttribute,
  isFedProperty,
  isFillable,
  PRESS_ATTR,
  PROP_PREFIX,
  usedBy,
  VARS_ATTR,
  varsOf,
} from '@beetle-design/contracts/attributes';
import { DesignError } from './error.js';

/** An attribute that is on by being there, set or taken off by what was given. */
function flag(el: Element, name: string, value: unknown) {
  if (value === false || value === 'false' || value === 0 || value === null) el.removeAttribute(name);
  else el.setAttribute(name, '');
}

/** Writes what `data-attr-<name>` says; refused where the design's own markup would be. */
export function setFilled(el: Element, attribute: string, value: unknown) {
  const name = attribute.slice(ATTR_PREFIX.length);
  if (!isFillable(name)) throw new DesignError(`${attribute} fills an attribute a component may not`);
  if (isBooleanAttribute(name)) return flag(el, name, value);
  if (value === null || (value === '' && emptyRemoves(name))) return el.removeAttribute(name);
  const text = String(value);
  const problem = fillValueProblem(name, text);
  if (problem) throw new DesignError(`${attribute} ${problem}`);
  el.setAttribute(name, text);
}

/** The attribute that says which of an element's `data-attr-*` were written on a use around it, and
    where each reads: there, not where the element is. */
export const FROM = 'data-bd-from';

/** A content key that a use gives one of its properties: the key, the `data` around the use and how
    many lists' rows it is in. */
export interface Fed {
  key: string;
  chain: string[];
  rows: number;
}

/** By attribute name, without `data-attr-`: the `data` chain, space separated, and the rows. */
export function fromOf(el: Element): Record<string, [chain: string, rows: number]> {
  try {
    return JSON.parse(el.getAttribute(FROM) ?? '{}') as Record<string, [string, number]>;
  } catch {
    // Written by a design, in a reading that does not take the runtime's stamps off first.
    return {};
  }
}

/** Makes `data-attr-<name>` on the element read what a use was given. */
export function feed(el: Element, name: string, { key, chain, rows }: Fed) {
  el.setAttribute(`${ATTR_PREFIX}${name}`, key);
  el.setAttribute(FROM, JSON.stringify({ ...fromOf(el), [name]: [chain.join(' '), rows] }));
}

/** What a use itself says for one of its attributes: the property of the outer use. A use in a
    template hands it on as its own property. What was pressed is the use's to say; not given, there
    is nothing to press. */
function give(el: Element, attribute: string, value: string) {
  const name = attribute.slice(ATTR_PREFIX.length);
  if (usedBy(el.localName) === undefined) return setFilled(el, attribute, value);
  if (!isFedProperty(name)) throw new DesignError(`${attribute} on <${el.localName}> cannot be filled`);
  if (isFillable(name)) return setFilled(el, attribute, value);
  el.setAttribute(name, value);
}

/** One attribute that reads a property: from content where the use takes it from there. */
function takeOne(el: Element, { name, value }: { name: string; value: string }, use: Element, fed?: Fed) {
  const press = name === PRESS_ATTR;
  if (fed) {
    if (press) el.removeAttribute(name);
    return feed(el, press ? name : name.slice(ATTR_PREFIX.length), fed);
  }
  const given = use.getAttribute(value.slice(PROP_PREFIX.length));
  if (press && given === null) el.removeAttribute(name);
  else if (press) el.setAttribute(name, given as string);
  else if (given !== null) give(el, name, given);
}

/** The attributes that read a property of the use; a property not given leaves what is written.
    `fed` holds the properties the use takes from content, which stay content keys here. */
export function fillFromUse(el: Element, use: Element, fed?: ReadonlyMap<string, Fed>) {
  for (const a of fromUse(el)) takeOne(el, a, use, fed?.get(a.value.slice(PROP_PREFIX.length)));
}

/** The attributes of an element that read a property of the use, as they are now. */
export function fromUse(el: Element): { name: string; value: string }[] {
  const found = [];
  for (const name of el.getAttributeNames()) {
    if (!(name === PRESS_ATTR || name.startsWith(ATTR_PREFIX))) continue;
    const value = el.getAttribute(name) ?? '';
    if (value.startsWith(PROP_PREFIX)) found.push({ name, value });
  }
  return found;
}

/** Attributes that name ids, space separated. */
const REFERS = [
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'aria-owns',
  'aria-flowto',
  'aria-details',
  'aria-errormessage',
  'aria-activedescendant',
  'for',
  'headers',
  'list',
  'popovertarget',
  'commandfor',
];

const refsOf = (el: Element): string[] => {
  const listed = REFERS.flatMap((name) => el.getAttribute(name)?.split(/\s+/) ?? []);
  const href = el.getAttribute('href');
  return href?.startsWith('#') ? [...listed, href.slice(1)] : listed;
};

function rename(el: Element, names: ReadonlyMap<string, string>) {
  const to = (id: string) => names.get(id) ?? id;
  const id = el.getAttribute('id');
  if (id !== null) el.setAttribute('id', to(id));
  for (const name of REFERS) {
    const value = el.getAttribute(name);
    if (value !== null) el.setAttribute(name, value.split(/\s+/).map(to).join(' '));
  }
  const href = el.getAttribute('href');
  if (href?.startsWith('#')) el.setAttribute('href', `#${to(href.slice(1))}`);
}

/** Gives the ids these elements both have and refer to names not in `taken`: the first use keeps
    them, a further one gets `<id>-bd2` and so on. Other ids are left as written. */
export function ownIds(elements: readonly Element[], taken: Set<string>) {
  const defined = new Set(elements.flatMap((el) => el.getAttribute('id') || []));
  if (defined.size === 0) return;
  const renamed = new Map<string, string>();
  for (const id of new Set(elements.flatMap(refsOf))) {
    if (!defined.has(id)) continue;
    let free = id;
    for (let n = 2; taken.has(free); n += 1) free = `${id}-bd${n}`;
    taken.add(free);
    if (free !== id) renamed.set(id, free);
  }
  if (renamed.size > 0) for (const el of elements) rename(el, renamed);
}

/** `data-vars`: the numbers of an object of the content, as custom properties. */
export function setVars(el: HTMLElement, value: unknown) {
  const vars = varsOf(value);
  if (!vars) throw new DesignError(`${VARS_ATTR}="${el.getAttribute(VARS_ATTR)}" is not an object of names to numbers`);
  for (const [property, number] of vars) el.style.setProperty(property, number);
}
