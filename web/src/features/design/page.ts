/* What a screen's markup asks of its design: the components it places, through `<bd-use>` and theirs,
   and every class, id and content key on them. */
import { attributesOf } from '../../../frame/attrs.js';
import { under } from './drawn.js';
import { parseComponent } from './markup.js';
import type { Names } from './styles.js';

const KEYS = /^data-(k|v|each|when|bind-.+|attr-.+)$/;

export interface Page extends Names {
  classes: Set<string>;
  ids: Set<string>;
  keys: Set<string>;
  /** The names of the components placed. */
  used: Set<string>;
  /** The screen and its components, as written. */
  markup: string[];
}

/** The names and content keys one element asks for, under the `data` of the uses around it. A row's
    key is noted as the key outside the list too, which the runtime falls back to. */
function note(page: Page, el: Element, chain: readonly string[]) {
  for (const name of el.classList) page.classes.add(name);
  if (el.id) page.ids.add(el.id);
  for (const a of attributesOf(el)) if (KEYS.test(a.name)) page.keys.add(under(chain, a.value.replace(/^empty:/, '')));
}

/** As many components as the runtime places (frame/expand.ts), so that one which places itself ends. */
const DEEPEST = 8;
const MOST = 2000;

interface Reading {
  page: Page;
  components: Record<string, string>;
  /** The components read, each under the `data` it was read with. */
  seen: Set<string>;
}

/** Reads the component one `<bd-use>` places, unless it was read under this `data` already. */
function place(reading: Reading, use: Element, chain: readonly string[], depth: number) {
  const { page, components, seen } = reading;
  const name = use.getAttribute('name') ?? '';
  if (depth >= DEEPEST || seen.size >= MOST || !Object.hasOwn(components, name)) return;
  const data = use.getAttribute('data');
  const inner = data === null ? chain : [...chain, data];
  const as = `${name} ${inner.join(' ')}`;
  if (seen.has(as)) return;
  seen.add(as);
  const source = components[name] ?? '';
  if (!page.used.has(name)) page.markup.push(source);
  page.used.add(name);
  // The object read is content of the screen as much as the keys in it.
  if (data !== null) page.keys.add(inner.join('.'));
  read(reading, templateOf(parseComponent(source)), inner, depth + 1);
}

function read(reading: Reading, root: ParentNode, chain: readonly string[], depth: number) {
  for (const el of root.querySelectorAll('*')) {
    note(reading.page, el, chain);
    if (el.localName === 'bd-use') place(reading, el, chain, depth);
  }
}

/** A component's template; markup without one is read whole. */
export const templateOf = (parsed: ParentNode): ParentNode => parsed.querySelector('template')?.content ?? parsed;

/** `root` is the screen's parsed markup, `html` the same as written. */
export function readPage(components: Record<string, string>, root: ParentNode, html: string): Page {
  const page: Page = { classes: new Set(), ids: new Set(), keys: new Set(), used: new Set(), markup: [html] };
  read({ page, components, seen: new Set() }, root, [], 0);
  return page;
}
