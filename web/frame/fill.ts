/* What differs per use of a component: an attribute filled from the content or from the use
   (`data-attr-*`), and ids the component's own elements refer to, which each further use gets as
   its own. Plain DOM. */
import { attributesOf } from './attrs.js';
import {
  ATTR_PREFIX,
  isBooleanAttribute,
  isFillable,
  isScriptUrl,
  PROP_PREFIX,
} from '@beetle-design/contracts/attributes';
import { DesignError } from './error.js';

/** Writes what `data-attr-<name>` says; refused where the design's own markup would be. */
export function setFilled(el: Element, attribute: string, value: unknown) {
  const name = attribute.slice(ATTR_PREFIX.length);
  if (!isFillable(name)) throw new DesignError(`${attribute} fills an attribute a component may not`);
  if (isBooleanAttribute(name)) {
    if (value === false || value === 'false' || value === 0 || value === null) el.removeAttribute(name);
    else el.setAttribute(name, '');
    return;
  }
  if (value === null) return el.removeAttribute(name);
  const text = String(value);
  if (name === 'href' && isScriptUrl(text)) throw new DesignError(`${attribute} gives a script URL`);
  el.setAttribute(name, text);
}

/** A link's target and motion may be the use's to say; not given, there is none. */
const LINKS = ['data-go', 'data-move'];

/** The attributes that read a property of the use; a property not given leaves what is written. */
export function fillFromUse(el: Element, use: Element) {
  for (const { name, value } of attributesOf(el)) {
    const link = LINKS.includes(name);
    if (!(link || name.startsWith(ATTR_PREFIX)) || !value.startsWith(PROP_PREFIX)) continue;
    const given = use.getAttribute(value.slice(PROP_PREFIX.length));
    if (link && given === null) el.removeAttribute(name);
    else if (link) el.setAttribute(name, given as string);
    else if (given !== null) setFilled(el, name, given);
  }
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
