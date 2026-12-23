/* Draws one screen into the frame's document: token variables per skin, <bd-use> expanded, content
   keys bound from the fixture, the state's start condition applied. Plain DOM. A problem in the
   design is a `DesignError`, whose message is the reason the viewer shows. */
import type { LoadPayload } from './protocol.js';

export class DesignError extends Error {}

/** Elements a design may not bring: scripts, other documents and redirects. The CSP refuses their
    loads too; removing them keeps the frame on this page. */
const BANNED = 'script, iframe, frame, object, embed, meta, link, base, portal';

const get = (o: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (at, k) => (at && typeof at === 'object' && Object.hasOwn(at, k) ? Reflect.get(at, k) : undefined),
      o,
    );

/** A content key's value: the list item's own, else the fixture's, else the schema's default. */
function valueOf(p: LoadPayload, key: string, scope: unknown): unknown {
  const own = scope === undefined ? undefined : get(scope, key);
  if (own !== undefined) return own;
  const set = get(p.fixture, key);
  return set ?? get(p.schema, `properties.${key.replaceAll('.', '.properties.')}.default`);
}

function tokensCss(tokens: LoadPayload['tokens']): string {
  const vars = (set: Record<string, string>) =>
    Object.entries(set)
      .map(([name, v]) => `--${name.replaceAll('.', '-')}:${v};`)
      .join('');
  const skins = Object.entries(tokens.skins).map(([skin, set]) => `[data-skin="${skin}"]{${vars(set)}}`);
  return `:root{${vars(tokens.all)}}${skins.join('')}`;
}

/** The attribute that says which component file an expanded element came from. */
export const FILE = 'data-bd-file';

/** Only the runtime says where an element came from. */
const unstamp = (root: Element) => {
  for (const el of root.querySelectorAll(`[${FILE}]`)) el.removeAttribute(FILE);
};

/** The element a component's template holds, with the use's attributes as `data-prop-*`. */
function component(p: LoadPayload, use: Element): Element {
  const name = use.getAttribute('name') ?? '';
  const source = Object.hasOwn(p.components, name) ? p.components[name] : undefined;
  if (source === undefined)
    throw new DesignError(
      `component "${name}" not found: components/${name}.html does not exist (used in ${p.screenPath})`,
    );
  const template = new DOMParser().parseFromString(source, 'text/html').querySelector('template');
  const first = template?.content.firstElementChild;
  if (!first) throw new DesignError(`components/${name}.html has no <template> with an element`);
  const node = first.cloneNode(true) as Element;
  unstamp(node);
  for (const el of [node, ...node.querySelectorAll('*')]) el.setAttribute(FILE, `components/${name}.html`);
  for (const a of use.attributes) if (a.name !== 'name') node.setAttribute(`data-prop-${a.name}`, a.value);
  return node;
}

function expand(p: LoadPayload, root: Element) {
  for (let pass = 0; pass < 8; pass += 1) {
    const uses = root.querySelectorAll('bd-use');
    if (uses.length === 0) return;
    if (uses.length > 2000) throw new DesignError(`${p.screenPath} places more than 2000 components`);
    for (const use of uses) use.replaceWith(component(p, use));
  }
  throw new DesignError('components nest more than 8 deep');
}

function bindText(p: LoadPayload, el: Element, key: string, scope: unknown) {
  const v = valueOf(p, key, scope);
  if (v === undefined)
    throw new DesignError(
      `content key "${key}" is not in content.schema.json (el:${el.getAttribute('data-id') ?? '?'})`,
    );
  el.textContent = String(v);
}

/** `data-when="empty:<key>"` shows the element while that list is empty. */
function bindWhen(p: LoadPayload, el: Element, condition: string) {
  if (!condition.startsWith('empty:'))
    throw new DesignError(`data-when="${condition}" in ${p.screenPath} is not a condition the runtime knows`);
  const list = valueOf(p, condition.slice('empty:'.length), undefined);
  (el as HTMLElement).hidden = Array.isArray(list) && list.length > 0;
}

function bindAttribute(p: LoadPayload, el: Element, a: Attr, scope: unknown) {
  if (a.name === 'data-k') bindText(p, el, a.value, scope);
  else if (a.name === 'data-v') (el as HTMLInputElement).value = String(valueOf(p, a.value, scope) ?? '');
  else if (a.name === 'data-when') bindWhen(p, el, a.value);
  else if (a.name.startsWith('data-bind-'))
    el.setAttribute(`data-${a.name.slice('data-bind-'.length)}`, String(Boolean(valueOf(p, a.value, scope))));
}

function bindNode(p: LoadPayload, done: WeakSet<Element>, root: Element, scope: unknown) {
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (done.has(el)) continue;
    done.add(el);
    for (const a of [...el.attributes]) bindAttribute(p, el, a, scope);
  }
}

/** One copy of a list's markup per item; element ids get the item's index so they stay unique. */
function bindList(p: LoadPayload, done: WeakSet<Element>, list: Element) {
  const key = list.getAttribute('data-each') ?? '';
  const items = valueOf(p, key, undefined) ?? [];
  if (!Array.isArray(items)) throw new DesignError(`data-each="${key}": the value is not a list`);
  if (items.length > 500) throw new DesignError(`data-each="${key}": more than 500 items`);
  const templates = [...list.children].map((c) => c.cloneNode(true) as Element);
  list.replaceChildren();
  items.forEach((item: unknown, i) => {
    for (const template of templates) {
      const copy = template.cloneNode(true) as Element;
      for (const el of [copy, ...copy.querySelectorAll('[data-id]')]) {
        const id = el.getAttribute('data-id');
        if (id !== null) el.setAttribute('data-id', `${id}.${i}`);
      }
      bindNode(p, done, copy, item);
      list.append(copy);
    }
  });
  done.add(list);
}

function bind(p: LoadPayload, root: Element) {
  const done = new WeakSet<Element>();
  for (const list of root.querySelectorAll('[data-each]')) bindList(p, done, list);
  bindNode(p, done, root, undefined);
}

export const byId = (id: string) => document.querySelector(`[data-id="${CSS.escape(id)}"]`);

function start(p: LoadPayload) {
  if (p.open === null) return;
  const el = byId(p.open);
  if (!el)
    throw new DesignError(
      `start.open: no element with data-id "${p.open}" in ${p.screenPath}; the condition matches nothing`,
    );
  el.setAttribute('data-open', '');
}

/** Runs one step, keeping a design's problem as its reason; anything else is a runtime fault. */
function attempt(step: () => void): string | null {
  try {
    step();
    return null;
  } catch (error) {
    if (error instanceof DesignError) return error.message;
    return `the runtime failed: ${String(error)}`;
  }
}

function styleSheet(): HTMLStyleElement {
  const existing = document.getElementById('bd-css');
  if (existing) return existing as HTMLStyleElement;
  const style = document.createElement('style');
  style.id = 'bd-css';
  document.head.append(style);
  return style;
}

/** Draws the screen in place and answers the reason it failed, or null. What could be drawn
    before a failure stays on screen. */
export function render(p: LoadPayload): string | null {
  document.documentElement.setAttribute('data-skin', p.skin);
  styleSheet().textContent = tokensCss(p.tokens) + p.css;
  const root = new DOMParser().parseFromString(`<body>${p.screen}</body>`, 'text/html').body;
  unstamp(root);
  const drawn = attempt(() => {
    expand(p, root);
    for (const el of root.querySelectorAll(BANNED)) el.remove();
    bind(p, root);
  });
  document.body.replaceChildren(...root.childNodes);
  return drawn ?? attempt(() => start(p));
}
