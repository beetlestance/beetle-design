/* What a screen's markup asks of its design: the components it places, through `<ui-name>` and theirs,
   and every class, id and content key on them. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { attributesOf } from '../../../frame/attrs.js';
import { under } from './drawn.js';
import { hashOf } from '../../../frame/hash.js';
import { parseMarkup } from './markup.js';
import type { Names } from './styles.js';

const KEYS = /^data-(text|v|each|when|vars|bind-.+|attr-.+)$/;

export interface Page extends Names {
  classes: Set<string>;
  ids: Set<string>;
  keys: Set<string>;
  /** The names of the components placed. */
  used: Set<string>;
  /** The screen and its components, as written. */
  markup: string[];
}

// Per-file summaries stay independent of the component graph. A new checkpoint
// follows the current placements and reads only the files whose bytes changed.
interface Summary {
  classes: string[];
  ids: string[];
  keys: string[];
  uses: { name: string; data: string | null }[];
}
const budget = 512 * 1024;
const index = new Map<string, { bytes: number; value: Summary }>();
let total = 0;
function extract(root: ParentNode): Summary {
  const classes = new Set<string>(),
    ids = new Set<string>(),
    keys = new Set<string>();
  const uses: Summary['uses'] = [];
  for (const el of root.querySelectorAll('*')) {
    for (const name of el.classList) classes.add(name);
    if (el.id) ids.add(el.id);
    for (const a of attributesOf(el)) if (KEYS.test(a.name)) keys.add(a.value.replace(/^empty:/, ''));
    const name = usedBy(el.localName);
    if (name !== undefined) uses.push({ name, data: el.getAttribute('data') });
  }
  return { classes: [...classes], ids: [...ids], keys: [...keys], uses };
}
function summary(html: string, template: boolean) {
  const key = (template ? 't' : 'b') + hashOf(html);
  const found = index.get(key);
  if (found) {
    index.delete(key);
    index.set(key, found);
    return found.value;
  }
  const root = parseMarkup(html);
  const value = extract(template ? templateOf(root) : root);
  const bytes =
    256 +
    JSON.stringify(value).length * 2 +
    value.uses.length * 80 +
    48 * (value.classes.length + value.keys.length + value.ids.length);
  if (bytes > budget) return value;
  index.set(key, { bytes, value });
  total += bytes;
  while (total > budget) {
    const first = index.entries().next().value;
    if (!first) break;
    total -= first[1].bytes;
    index.delete(first[0]);
  }
  return value;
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

/** Reads the component one `<ui-name>` places, unless it was read under this `data` already. */
function place(reading: Reading, use: Summary['uses'][number], chain: readonly string[], depth: number) {
  const { page, components, seen } = reading;
  const { name, data } = use;
  if (depth >= DEEPEST || seen.size >= MOST || !Object.hasOwn(components, name)) return;

  const inner = data === null ? chain : [...chain, data];
  const as = `${name} ${inner.join(' ')}`;
  if (seen.has(as)) return;
  seen.add(as);
  const source = components[name] ?? '';
  if (!page.used.has(name)) page.markup.push(source);
  page.used.add(name);
  // The object read is content of the screen as much as the keys in it.
  if (data !== null) page.keys.add(inner.join('.'));
  read(reading, summary(source, true), inner, depth + 1);
}

function read(reading: Reading, part: Summary, chain: readonly string[], depth: number) {
  const { page } = reading;
  for (const name of part.classes) page.classes.add(name);
  for (const id of part.ids) page.ids.add(id);
  for (const key of part.keys) page.keys.add(under(chain, key));
  for (const use of part.uses) place(reading, use, chain, depth);
}

/** A component's template; markup without one is read whole. */
export const templateOf = (parsed: ParentNode): ParentNode => parsed.querySelector('template')?.content ?? parsed;

/** A thumbnail reads the body, a stamp reads the template if present. */
export function readPage(components: Record<string, string>, html: string, template: boolean): Page {
  const page: Page = { classes: new Set(), ids: new Set(), keys: new Set(), used: new Set(), markup: [html] };
  read({ page, components, seen: new Set() }, summary(html, template), [], 0);
  return page;
}
