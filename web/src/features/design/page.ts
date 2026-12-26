/* What a screen's markup asks of its design: the components it places, through `<bd-use>` and theirs,
   and every class, id and content key on them. */
import { parseMarkup } from './markup.js';
import type { Names } from './styles.js';

const KEYS = /^data-(k|v|each|when|bind-.+)$/;

export interface Page extends Names {
  classes: Set<string>;
  ids: Set<string>;
  keys: Set<string>;
  /** The names of the components placed. */
  used: Set<string>;
  /** The screen and its components, as written. */
  markup: string[];
}

/** The names and content keys one element asks for. */
function note(page: Page, el: Element) {
  for (const name of el.classList) page.classes.add(name);
  if (el.id) page.ids.add(el.id);
  for (const a of el.attributes) if (KEYS.test(a.name)) page.keys.add(a.value.replace(/^empty:/, ''));
}

function read(page: Page, components: Record<string, string>, root: ParentNode) {
  for (const el of root.querySelectorAll('*')) {
    note(page, el);
    const name = el.localName === 'bd-use' ? (el.getAttribute('name') ?? '') : '';
    if (page.used.has(name) || !Object.hasOwn(components, name)) continue;
    page.used.add(name);
    const source = components[name] ?? '';
    page.markup.push(source);
    read(page, components, templateOf(parseMarkup(source)));
  }
}

/** A component's template; markup without one is read whole. */
export const templateOf = (parsed: Document): ParentNode => parsed.querySelector('template')?.content ?? parsed.body;

/** `root` is the screen's parsed markup, `html` the same as written. */
export function readPage(components: Record<string, string>, root: ParentNode, html: string): Page {
  const page: Page = { classes: new Set(), ids: new Set(), keys: new Set(), used: new Set(), markup: [html] };
  read(page, components, root);
  return page;
}
