/* A part of a design in words a person knows, "Mark done button" or "Notes card": its accessible
   name or its own words, else what its content is called, then its kind. Read from a version's
   markup and fixtures. The one place a part is named. */
import { attributesOf } from '../../../frame/attrs.js';
import { ATTR_PREFIX, textKeyOf } from '@beetle-design/contracts/attributes';
import { chainOf, FILE, ROOT } from '../../../frame/expand.js';
import type { Anchor } from '../../../frame/protocol.js';
import { drawnAt, inRow, listAround, under } from './drawn.js';
import { elementIn } from './elements.js';
import { contentAt, contentOfAll } from './folders.js';
import type { Design } from './model.js';

const SHORT = 32;
const HEADING = 'h1, h2, h3, h4, h5, h6, legend, caption, [role="heading"]';

/** Words in a class or a role that say what a thing is. */
const CALLED: Record<string, string> = {
  card: 'card',
  chip: 'chip',
  tag: 'tag',
  badge: 'badge',
  pill: 'pill',
  avatar: 'avatar',
  toggle: 'switch',
  switch: 'switch',
  menu: 'menu',
  menuitem: 'menu item',
  banner: 'banner',
  toolbar: 'toolbar',
  dialog: 'dialog',
  modal: 'dialog',
  sheet: 'sheet',
  tabs: 'tabs',
  tab: 'tab',
  btn: 'button',
  button: 'button',
  link: 'link',
  row: 'row',
  list: 'list',
  field: 'field',
  input: 'field',
  checkbox: 'checkbox',
  radio: 'option',
  panel: 'panel',
  sidebar: 'sidebar',
  navigation: 'navigation',
  nav: 'navigation',
  alert: 'alert',
  tooltip: 'tooltip',
  heading: 'heading',
  listitem: 'row',
};

const TAGS: Record<string, string> = {
  button: 'button',
  a: 'link',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  select: 'field',
  textarea: 'field',
  img: 'image',
  svg: 'image',
  ul: 'list',
  ol: 'list',
  li: 'row',
  table: 'table',
  tr: 'row',
  td: 'cell',
  th: 'cell',
  nav: 'navigation',
  header: 'header',
  footer: 'footer',
  form: 'form',
  section: 'section',
  aside: 'sidebar',
  dialog: 'dialog',
  p: 'text',
  label: 'field',
};

/** What a press does says more of these than a class does. */
const FIRST = ['button', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'input', 'select', 'textarea'];

const INPUTS: Record<string, string> = { checkbox: 'checkbox', radio: 'option', submit: 'button', button: 'button' };

const spoken = (id: string) => id.replaceAll(/[-_]/g, ' ');
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The kind its class says, else, for a component's outermost element, the component. */
function calledBy(el: Element, anchor: Anchor): string | undefined {
  const named = [...el.classList].find((c) => CALLED[c]);
  if (named) return CALLED[named];
  // Drawn by a component, the element says which; read from its file, the anchor does.
  const drawn = el.getAttribute(FILE);
  const component = /^components\/(.+)\.html$/.exec(drawn ?? anchor.file)?.[1];
  const outermost = drawn === null ? !el.parentElement?.closest('[data-id]') : el.hasAttribute(ROOT);
  return component && outermost ? spoken(component) : undefined;
}

export function kindOf(el: Element, anchor: Anchor): string | undefined {
  const tag = el.localName;
  if (tag === 'input') return INPUTS[el.getAttribute('type') ?? ''] ?? 'field';
  const role = CALLED[el.getAttribute('role') ?? ''];
  if (role) return role;
  return FIRST.includes(tag) ? TAGS[tag] : (calledBy(el, anchor) ?? TAGS[tag]);
}

const at = (value: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (from, k) => (from && typeof from === 'object' && Object.hasOwn(from, k) ? Reflect.get(from, k) : undefined),
      value,
    );

interface Source {
  design: Design;
  fixture: Record<string, unknown>;
}

const defaultOf = ({ design }: Source, key: string) =>
  at(design.schema, `properties.${key.replaceAll('.', '.properties.')}.default`);

/** What a content key shows; in a list, only what every row shows alike. */
function shownBy(source: Source, el: Element, key: string): string | undefined {
  const list = listAround(el);
  const items = list ? at(source.fixture, list) : undefined;
  const rowKey = list ? inRow(el, key) : key;
  const values = Array.isArray(items) ? items.map((item) => at(item, rowKey)) : [];
  const own = new Set(values.filter((v) => v !== undefined));
  if (own.size > 1) return undefined;
  const full = under(chainOf(el), key);
  const value = [...own][0] ?? at(source.fixture, full) ?? defaultOf(source, full);
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The words in an element, as the fixture fills them in; one entry for each piece. */
function words(source: Source, el: Element): string[] {
  const key = el.getAttribute('data-text');
  if (key !== null) return [tidy(shownBy(source, el, key))].filter(Boolean);
  return [...el.childNodes].flatMap((node) => {
    if (node instanceof Element) return words(source, node);
    return node.nodeType === Node.TEXT_NODE && tidy(node.textContent) ? [tidy(node.textContent)] : [];
  });
}

/** The words of what labels it: the element `aria-labelledby` names, or the field's label. */
function labelledBy(source: Source, el: Element): string {
  const by = el.getAttribute('aria-labelledby')?.split(' ')[0];
  const target = by ? (el.getRootNode() as ParentNode).querySelector(`#${CSS.escape(by)}`) : null;
  const field = ['input', 'select', 'textarea'].includes(el.localName) ? el.closest('label') : null;
  const from = target ?? field;
  return from ? words(source, from).join(' ') : '';
}

/** An attribute as the frame has it: filled from the content where `data-attr-*` says so. */
function attributeText(source: Source, el: Element, name: string): string {
  const key = textKeyOf(`${ATTR_PREFIX}${name}`, el.getAttribute(`${ATTR_PREFIX}${name}`) ?? '');
  return tidy(key ? shownBy(source, el, key) : el.getAttribute(name));
}

/** The name given to assistive technology. */
function labelled(source: Source, el: Element): string {
  const direct = ['aria-label', 'alt', 'title', 'placeholder'].map((a) => attributeText(source, el, a)).find(Boolean);
  const said = direct ?? labelledBy(source, el);
  if (said) return said;
  const pressed = el.localName === 'input' && ['submit', 'button'].includes(el.getAttribute('type') ?? '');
  return pressed ? tidy(el.getAttribute('value')) : '';
}

/** "detail.notes" on the element, or on the one element in it that shows content: "notes". */
function keyWord(el: Element): string | undefined {
  const keyed = ['data-text', 'data-v', 'data-each'];
  const own = keyed.map((a) => el.getAttribute(a)).find((k) => k !== null);
  const inside = [...el.querySelectorAll('[data-text], [data-v], [data-each]')];
  const one = inside.length === 1 ? keyed.map((a) => inside[0]?.getAttribute(a)).find((k) => k != null) : undefined;
  const key = own ?? one;
  const word = key?.split('.').at(-1);
  return word ? capital(spoken(word.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())) : undefined;
}

/** A part whose own words stand for it: they are one piece, or it is a thing to press. */
function ownWords(source: Source, el: Element): string | undefined {
  const found = words(source, el);
  const pressed = ['button', 'a'].includes(el.localName);
  return found.length === 1 || pressed ? found.join(' ') || undefined : undefined;
}

function nameOf(source: Source, el: Element): string | undefined {
  const said = labelled(source, el);
  if (said) return said;
  const own = ownWords(source, el);
  if (own && own.length <= SHORT) return own;
  const heading = el.querySelector(HEADING);
  const headed = heading ? words(source, heading).join(' ') : '';
  if (headed && headed.length <= SHORT) return headed;
  const word = keyWord(el);
  if (word) return word;
  return own && `${own.slice(0, SHORT - 1).trimEnd()}…`;
}

function fixtureOf(design: Design, profile: string | undefined, screen: string | undefined) {
  const at = (name: string) => (screen === undefined ? contentOfAll(design, name) : contentAt(design, screen, name));
  return at(profile ?? '') ?? at(design.file.profiles[0]?.id ?? '') ?? {};
}

/** A part, and, when it is one seen on a page, which of its copies there. */
type Named = Anchor & { copy?: number };

/** The element as the screens draw it, when that says more than its file does: the content it reads
    through `data`, or what fills a slot in it. */
function drawnOf(design: Design, anchor: Named, el: Element, screen: string | undefined): Element[] {
  if (!/^components\//.test(anchor.file)) return [el];
  const drawn = drawnAt(design, anchor, screen).map((d) => d.el);
  // A slot, the content read, or an attribute the use fills.
  const filled = attributesOf(el).some((a) => a.name.startsWith(ATTR_PREFIX));
  const says = filled || el.querySelector('slot') !== null || drawn.some((d) => chainOf(d).length > 0);
  if (!says || drawn.length === 0) return [el];
  // Outside lists the copies are these, in the page's order.
  const own = screen !== undefined && !drawn.some(listAround) ? drawn[anchor.copy ?? drawn.length] : undefined;
  return own ? [own] : drawn;
}

/** "Mark done button"; undefined when the version lacks the part or nothing is known of it. Drawn in
    several places with different words, as a component used twice with other `data`, it is named by
    what they share: say which `screen` to have that one's words. */
export function partName(design: Design, anchor: Named, profile?: string, screen?: string): string | undefined {
  const el = elementIn(design, anchor);
  if (!el) return undefined;
  const kind = kindOf(el, anchor);
  const source = { design, fixture: fixtureOf(design, profile, screen) };
  const names = new Set(drawnOf(design, anchor, el, screen).map((drawn) => nameOf(source, drawn)));
  const name = names.size === 1 ? [...names][0] : keyWord(el);
  // "text" alone says nothing.
  if (!name) return kind === 'text' || kind === undefined ? undefined : capital(kind);
  if (!kind || name.toLowerCase().endsWith(kind)) return name;
  return `${name} ${kind}`;
}

/** Tags in plain words, for an element that nothing else names. */
const PLAIN: Record<string, string> = {
  ...TAGS,
  div: 'box',
  span: 'text',
  input: 'field',
  g: 'group',
  path: 'shape',
  rect: 'shape',
  circle: 'shape',
  ellipse: 'shape',
  line: 'shape',
  polyline: 'shape',
  polygon: 'shape',
  use: 'shape',
};

/** The component that draws it, "Icon home". */
function componentOf(el: Element, anchor: Anchor): string | undefined {
  const name = /^components\/(?:.*\/)?(.+)\.html$/.exec(el.getAttribute(FILE) ?? anchor.file)?.[1];
  return name && capital(spoken(name));
}

/** What a line of a list calls an element, which must be something: its name, else its component's,
    else its tag in plain words. */
export function lineName(design: Design | undefined, anchor: Anchor, profile?: string, screen?: string): string {
  const el = design && elementIn(design, anchor);
  if (!el) return 'Element';
  const named = partName(design, anchor, profile, screen) ?? componentOf(el, anchor);
  return named ?? capital(PLAIN[el.localName] ?? 'element');
}

/** "On the Notes card", else "On el:d5". */
export function onPart(name: string | undefined, id: string): string {
  if (name === undefined) return `On el:${id}`;
  // A kind alone starts with a capital only as a heading of its own.
  const said = Object.values({ ...CALLED, ...TAGS }).includes(name.toLowerCase()) ? name.toLowerCase() : name;
  return `On the ${said}`;
}
