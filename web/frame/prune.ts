/* A glanced-at thumbnail is not asked anything, so what `data-when` hides for its state is not
   built: the element stays, with its attributes, and what is inside it is never placed or bound. A
   screen may hold the markup of dozens of states. Where something on view could depend on what is
   inside, it is built after all. */
import { statesNamed } from '@beetle-design/contracts/address';
import { ATTR_PREFIX, MARK_PREFIX } from '@beetle-design/contracts/attributes';
import { componentBody } from './parsed.js';
import type { LoadPayload } from './protocol.js';

/** Only looked at: nothing is pressed in it, measured, checked or found. */
export const glanced = (p: LoadPayload) =>
  p.glance === true && p.still === true && !p.run && !p.pin && !p.inspect && !p.conditions?.length;

/** What an element would hold once built, its components too. */
interface Inside {
  /** Tags, `.classes`, `#ids` and `[attributes]`, those a drawing would set among them. */
  names: Set<string>;
  dataIds: Set<string>;
  /** Something that reaches the rest of the page even while not shown. */
  reaches: boolean;
}

/** A `<style>`, a sprite or a gradient referred to from outside, a radio that unchecks another of
    its group, a `<details>` that closes one. */
const REACHES = [
  'style',
  'symbol',
  'defs',
  'svg [id]',
  'input[type="radio" i]',
  `input[${ATTR_PREFIX}type]`,
  'details[name]',
].join(', ');

/** The attributes an element has, or may be given as it is drawn. */
function attributesOf(el: Element): string[] {
  return [...el.attributes].flatMap(({ name }) => {
    if (name.startsWith(ATTR_PREFIX)) return [name, name.slice(ATTR_PREFIX.length)];
    if (name.startsWith(MARK_PREFIX)) return [name, `data-${name.slice(MARK_PREFIX.length)}`];
    if (name.startsWith('data-bind-')) return [name, `data-${name.slice('data-bind-'.length)}`];
    return name === 'data-when' ? [name, 'hidden'] : [name];
  });
}

function note(inside: Inside, el: Element) {
  inside.names.add(el.localName.toLowerCase());
  for (const name of el.classList) inside.names.add(`.${name}`);
  if (el.id) inside.names.add(`#${el.id}`);
  for (const name of attributesOf(el)) inside.names.add(`[${name}]`);
  const id = el.getAttribute('data-id');
  if (id !== null) inside.dataIds.add(id);
  // What `:checked` can match.
  if (el.matches('input, option')) inside.names.add(':checked');
  inside.reaches ||= el.matches(REACHES);
}

function insideOf(el: Element, components: Record<string, string>): Inside {
  const inside: Inside = { names: new Set(), dataIds: new Set(), reaches: false };
  const read = new Set<string>();
  const walk = (parent: Element) => {
    for (const child of parent.querySelectorAll('*')) {
      note(inside, child);
      const name = child.localName === 'bd-use' ? (child.getAttribute('name') ?? '') : '';
      if (!name || read.has(name) || !Object.hasOwn(components, name)) continue;
      read.add(name);
      const template = componentBody(components[name] ?? '').querySelector('template');
      const root = template?.content.firstElementChild;
      if (!root) continue;
      note(inside, root);
      walk(root);
    }
  };
  walk(el);
  return inside;
}

/** The text in the brackets that open at `from`. */
function bracketed(text: string, from: number): string {
  let depth = 1;
  let at = from;
  for (; at < text.length && depth > 0; at += 1) depth += text[at] === '(' ? 1 : text[at] === ')' ? -1 : 0;
  return text.slice(from, at - 1);
}

const ATTRIBUTE = /\[\s*([^\s\]~|^$*=]+)(?:"[^"]*"|'[^']*'|[^\]"'])*\]/g;
/** Nothing in a page nobody touches is in these. */
const UNTOUCHED = /:(hover|active|focus)/;

/** What one selector's last compound asks of an element, or null when it matches nothing here.
    What it does not say for certain is not asked, so more is built rather than less. */
function needsOf(selector: string): string[] | null {
  const last =
    selector
      .trim()
      .split(/[\s>+~]+/)
      .at(-1) ?? '';
  if (UNTOUCHED.test(last)) return null;
  // An escape or a bracket left unread: it could name anything.
  if (/[\\"'[\]]/.test(last)) return [];
  const attributes = [...last.matchAll(/@([^@]*)@/g)].map((m) => `[${m[1]}]`);
  const names = last.replace(/@[^@]*@|::?[\w-]+/g, '').match(/[.#]?[\p{L}\p{N}_-]+/gu) ?? [];
  const checked = last.includes(':checked') ? [':checked'] : [];
  // Set by the runtime or from the use, so never missing.
  return [...names, ...checked, ...attributes.filter((a) => !/^\[data-(bd|prop)-/.test(a))];
}

/** The selectors of one `:has()`, its attributes written `@name@` and without what `:not()`,
    `:is()` and the like hold, which is not asked for. */
function selectorsOf(argument: string): string[] {
  let text = argument.replace(ATTRIBUTE, '@$1@');
  while (/\([^()]*\)/.test(text)) text = text.replace(/\([^()]*\)/g, '');
  return text.split(',');
}

/** What each selector inside a `:has()` of these styles asks for. */
function hasNeeds(styles: readonly string[]): string[][] {
  const needs: string[][] = [];
  for (const css of styles)
    for (const found of css.matchAll(/:has\(/gi))
      for (const selector of selectorsOf(bracketed(css, found.index + found[0].length))) {
        const asked = needsOf(selector);
        if (asked) needs.push(asked);
      }
  return needs;
}

/** The text of the `<style>` elements in markup. */
const stylesIn = (markup: string) => [...markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style/gi)].map((m) => m[1] ?? '');

/** Whether something on view may depend on what is inside: a `:has()` that could match there, the
    element the state opens, or markup that reaches out. */
function looksIn(p: LoadPayload, el: Element, needs: readonly string[][]): boolean {
  const inside = insideOf(el, p.components);
  if (inside.reaches || p.open?.split('/').some((id) => inside.dataIds.has(id))) return true;
  return needs.some((asked) => asked.every((name) => inside.names.has(name)));
}

/** An element with something inside that a state's `data-when` hides for this state. */
function hidden(el: Element, state: string): boolean {
  // Only a state's condition hides for certain: `empty:` sets `hidden`, which a style can undo.
  const states = statesNamed(el.getAttribute('data-when') ?? '');
  // A use's or a slot's own condition is not read: it is replaced by what it places.
  return !!states && !states.includes(state) && !el.localName.startsWith('bd-') && el.firstChild !== null;
}

/** Answers what empties the hidden elements under `root`, to be run before components are placed in
    them, and how many it has emptied. */
export function pruner(p: LoadPayload) {
  const needs = glanced(p) ? hasNeeds([p.css, ...[p.screen, ...Object.values(p.components)].flatMap(stylesIn)]) : [];
  const seen = new WeakSet<Element>();
  const pruned = { count: 0 };
  const prune = (root: Element) => {
    if (!glanced(p)) return;
    for (const el of root.querySelectorAll('[data-when]')) {
      if (seen.has(el) || !root.contains(el) || !hidden(el, p.state ?? '')) continue;
      seen.add(el);
      if (looksIn(p, el, needs)) continue;
      // A space, so that `:empty` answers as it did.
      el.replaceChildren(' ');
      pruned.count += 1;
    }
  };
  return { prune, pruned };
}
