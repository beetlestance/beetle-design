/* The controls one state of a screen draws, and what each says was pressed: its page with the
   components in place, without what `data-when` or `hidden` keeps out, with a list's rows only
   where it has some, and without what is disabled. Read as web/frame draws it, but not drawn. Pure. */
import { statesNamed } from '@beetle-design/contracts/address';
import { ATTR_PREFIX, PRESS_ATTR, PROP_PREFIX, TEXT_ATTR } from '@beetle-design/contracts/attributes';
import type { Element } from './design-html.js';
import { readMarkup, type At, type Files, type Walk } from './handoff-parts.js';
import { member, valuesOf, type Content } from './row-values.js';

/** A control, located at the element that names its press, in the file of the flat design. */
export interface Control {
  press: string;
  file: string;
  line: number;
  id: string | undefined;
}

export interface Look {
  screen: string;
  /** The state's id, and those of what is laid over it. */
  states: readonly string[];
  markup: string;
  content: Content;
}

const read = (content: Content, at: At, key: string) => valuesOf(content, { key, chain: at.chain, rows: at.rows });

/** Whether a flag such as `disabled` is on, as web/frame/fill.ts has it. */
const truthy = (value: unknown) => ![undefined, null, false, 'false', 0, ''].includes(value as string);

/** A property of the element's use: what it says, or what it takes from content. */
function propOf(content: Content, at: At, name: string): unknown[] {
  const fed = at.fed?.get(name);
  if (fed) return read(content, fed.from, fed.key);
  const written = at.placedBy?.use.attrs.get(name);
  return written === undefined ? [] : [written];
}

function isDisabled(el: Element, at: At, content: Content): boolean {
  if (el.attrs.has('disabled')) return true;
  const filled = el.attrs.get(`${ATTR_PREFIX}disabled`);
  if (filled === undefined) return false;
  if (filled.startsWith(PROP_PREFIX)) {
    const prop = filled.slice(PROP_PREFIX.length);
    // A use's `disabled=""` is one; no text from the content is none.
    if (!at.fed?.has(prop)) return at.placedBy?.use.attrs.has(prop) === true;
    // In a list, one element stands for every row: off only where every row is.
    const found = propOf(content, at, prop);
    return found.length > 0 && found.every(truthy);
  }
  const values = read(content, at, filled);
  return values.length > 0 && values.every(truthy);
}

function hidden(el: Element, look: Look, at: At): boolean {
  if (el.attrs.has('hidden')) return true;
  const when = el.attrs.get('data-when');
  if (when === undefined) return false;
  const states = statesNamed(when);
  if (states) return !look.states.some((state) => states.includes(state));
  const list = member(look.content.fixture, [...at.chain, when.slice('empty:'.length)].join('.'));
  return Array.isArray(list) && list.length > 0;
}

const gives = (at: At, prop: string) => at.fed?.has(prop) === true || at.placedBy?.use.attrs.has(prop) === true;

/** What the element says was pressed, and where that name is written. */
function controlsOf(el: Element, at: At, content: Content): Control[] {
  const here = { file: at.file, line: el.line, id: el.id };
  const named = (values: unknown[], where = here) =>
    values.flatMap((v) => (typeof v === 'string' && v !== '' ? [{ press: v, ...where }] : []));
  const written = el.attrs.get(PRESS_ATTR);
  const filled = el.attrs.get(`${ATTR_PREFIX}${PRESS_ATTR}`);
  if (filled !== undefined && !filled.startsWith(PROP_PREFIX)) return named(read(content, at, filled));
  // From the use where it gives the property; else what the element writes stays.
  const prop = [filled, written].find((v) => v?.startsWith(PROP_PREFIX))?.slice(PROP_PREFIX.length);
  if (prop !== undefined && gives(at, prop)) {
    const use = at.placedBy && { file: at.placedBy.file, line: at.placedBy.use.line, id: at.placedBy.use.id };
    return named(propOf(content, at, prop), use);
  }
  return written === undefined || written.startsWith(PROP_PREFIX) ? [] : named([written]);
}

/** A plain element whose words are all it shows, with none to show: nothing to press. */
const blank = (el: Element, at: At, content: Content) => {
  const key = el.attrs.get(TEXT_ATTR);
  return key !== undefined && el.children.length === 0 && read(content, at, key).every((v) => v === '');
};

export function controlsDrawn(flat: Files, look: Look, parse: (text: string) => Element[]): Control[] {
  const controls: Control[] = [];
  const walk: Walk = {
    drawn: (el, at) => !hidden(el, look, at),
    element: (el, at) => {
      if (!isDisabled(el, at, look.content) && !blank(el, at, look.content))
        controls.push(...controlsOf(el, at, look.content));
    },
    rows: (at) => {
      const list = at.rows.at(-1);
      if (!list) return true;
      const around = at.rows.slice(0, -1);
      const items = valuesOf(look.content, { key: list.key, chain: list.chain, rows: around });
      return items.some((found) => Array.isArray(found) && found.length > 0);
    },
  };
  readMarkup(flat, look.screen, { markup: look.markup, parse, walk });
  return controls;
}
