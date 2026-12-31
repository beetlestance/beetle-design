/* Draws one screen into the frame's document: token variables per skin, each <ui-name> expanded
   (expand.ts), the components' own styles (scoped.ts), content keys bound from the fixture, the
   state's start condition applied. Plain DOM. A problem in the
   design is a `DesignError`, whose message is the reason the viewer shows. */
import { binds, type Written } from './attrs.js';
import { statesOn } from './play-protocol.js';
import { statesNamed } from '@beetle-design/contracts/address';
import {
  ATTR_PREFIX,
  isBooleanAttribute,
  isMarkName,
  MARK_PREFIX,
  PROP_PREFIX,
  TEXT_ATTR,
  VARS_ATTR,
} from '@beetle-design/contracts/attributes';
import { tokensCss } from '@beetle-design/contracts/tokens-css';
import { openTarget } from './address.js';
import { chainOf, DesignError, expand, FILE, unstamp } from './expand.js';
import { fromOf, ownIds, setFilled, setVars } from './fill.js';
import { componentBody, drawnBefore, keepFor, parseBody } from './parsed.js';
import { ROWS_MAX, type LoadPayload } from './protocol.js';
import { adoptStyles, setStyles } from './scoped.js';
import type { Templates, Targets } from './versions.js';
import { showCells } from './shown.js';

export { DesignError, FILE } from './expand.js';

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

/** Where an element reads: a list item's own content, else the fixture's under `base`, the `data`
    of the uses around it. */
export interface At {
  scope: unknown;
  base: string;
}

/** A list's item, and the `data` around the list it is of. */
interface Row {
  item: unknown;
  chain: string[];
}

/** Uses inside a row read from the item by their `data`; what is written outside the list's `data`
    reads no row. */
function atChain(chain: string[], row?: Row): At {
  const inRow = row?.chain.every((step, i) => chain[i] === step);
  const scope = row && inRow ? chain.slice(row.chain.length).reduce(get, row.item) : undefined;
  return { scope, base: chain.join('.') };
}

const atOf = (el: Element, row?: Row) => atChain(chainOf(el), row);

const fullKey = (key: string, { base }: At) => (base ? `${base}.${key}` : key);

/** A content key's value: the list item's own, else the fixture's, else the schema's default. */
function valueOf(p: LoadPayload, key: string, at: At): unknown {
  const own = at.scope === undefined ? undefined : get(at.scope, key);
  if (own !== undefined) return own;
  const full = fullKey(key, at);
  return get(p.fixture, full) ?? get(p.schema, `properties.${full.replaceAll('.', '.properties.')}.default`);
}

/** One time the drawing read the content: for what, which key, where, and what it got. Text and
    field values can be changed where they are (patch.ts); the rest shapes the page. */
export interface Read {
  el: Element;
  how: 'text' | 'value' | 'shape';
  key: string;
  at: At;
  value: unknown;
}

/** A content key's value, as `valueOf` reads it, for patch.ts. */
export const contentOf = (p: LoadPayload, key: string, at: At) => valueOf(p, key, at);

/** What a drawing did to one element for its state, to undo and do again for another (patch.ts). */
export interface Effect {
  el: Element;
  undo: () => void;
  apply: (states: readonly string[]) => void;
}

/** What a drawing did for its state and what it opened. */
export interface ByState {
  effects: Effect[];
  close: () => void;
}

/** One drawing: what it draws, the elements already bound and what was read of the content. */
interface Binding {
  p: LoadPayload;
  done: WeakSet<Element>;
  reads: Read[];
  effects: Effect[];
  /** Rows drawn so far by lists inside lists' rows. */
  inner: number;
  /** Something else writes where a state does, so only a new drawing gives another state. */
  unsure: boolean;
}

function read({ p, reads }: Binding, el: Element, how: Read['how'], key: string, at: At): unknown {
  const value = valueOf(p, key, at);
  reads.push({ el, how, key, at, value });
  return value;
}

function found(b: Binding, el: Element, how: Read['how'], key: string, at: At): unknown {
  const value = read(b, el, how, key, at);
  if (value === undefined)
    throw new DesignError(
      `content key "${fullKey(key, at)}" is not in content.schema.json (el:${el.getAttribute('data-id') ?? '?'})`,
    );
  return value;
}

function bindText(b: Binding, el: Element, key: string, at: At) {
  el.textContent = String(found(b, el, 'text', key, at));
}

/** `data-attr-<name>="key"`; one that reads the use was filled as the component was placed. What a
    use takes from content reads where the use is written: `rows` are the lists' rows around. */
function bindFill(b: Binding, el: Element, { name, value: key }: Written, rows: readonly Row[]) {
  if (key.startsWith(PROP_PREFIX)) return;
  const target = name.slice(ATTR_PREFIX.length);
  const from = fromOf(el)[target];
  const at = from ? atChain(from[0].split(' ').filter(Boolean), rows[from[1] - 1]) : atOf(el, rows.at(-1));
  const value = found(b, el, 'shape', key, at);
  // Only the runtime makes one of these: a property the use takes from content, for styles.
  if (from && target.startsWith('data-prop-')) {
    if (value === null) el.removeAttribute(target);
    else el.setAttribute(target, String(value));
    return;
  }
  // No text is no flag; a use's `disabled=""` is one.
  setFilled(el, name, value === '' && isBooleanAttribute(target) ? false : value);
}

/** Puts these attributes of an element back as they are now. */
function asWas(el: Element, names: readonly string[]): () => void {
  const was = names.map((name) => el.getAttribute(name));
  return () =>
    names.forEach((name, i) => {
      // Written first: the browser may not yet have made the attribute of what a script set, and
      // then removing it leaves an empty one behind.
      el.setAttribute(name, was[i] ?? '');
      if (was[i] === null) el.removeAttribute(name);
    });
}

/** Does `apply` for the state drawn, and notes it. */
function byState(b: Binding, el: Element, names: readonly string[], apply: Effect['apply']) {
  b.effects.push({ el, undo: asWas(el, names), apply });
  apply(statesOn(b.p));
}

/** `data-mark-busy="state:loading"` sets `data-busy="true"` in those states. */
function bindMark(b: Binding, el: Element, { name, value }: Written) {
  const mark = name.slice(MARK_PREFIX.length);
  const states = statesNamed(value);
  if (!states || !isMarkName(mark))
    throw new DesignError(`${name}="${value}" in ${b.p.screenPath} is not a mark by state`);
  if (el.hasAttribute(`data-bind-${mark}`)) b.unsure = true;
  byState(b, el, [`data-${mark}`], (on) => {
    if (on.some((state) => states.includes(state))) el.setAttribute(`data-${mark}`, 'true');
  });
}

/** A list outside a list's rows, and `data-when="empty:…"`, read no row: only the `data` around them. */
const outOfRows = (el: Element): At => ({ scope: undefined, base: chainOf(el).join('.') });

/** Shown only in the states named; the design's own `display` does not bring it back. */
function bindStates(b: Binding, el: HTMLElement, states: string[]) {
  byState(b, el, ['hidden', 'style'], (on) => {
    el.hidden = !on.some((state) => states.includes(state));
    if (el.hidden) el.style.setProperty('display', 'none', 'important');
  });
}

/** `data-when="empty:<key>"` shows the element while that list is empty, `state:<id> <id>` in those
    states. */
function bindWhen(b: Binding, el: Element, condition: string) {
  const states = statesNamed(condition);
  if (states) return bindStates(b, el as HTMLElement, states);
  if (!condition.startsWith('empty:'))
    throw new DesignError(`data-when="${condition}" in ${b.p.screenPath} is not a condition the runtime knows`);
  const list = read(b, el, 'shape', condition.slice('empty:'.length), outOfRows(el));
  (el as HTMLElement).hidden = Array.isArray(list) && list.length > 0;
}

/** An element being bound: where it reads, and the lists' rows around it, the outermost first. */
interface Bind {
  el: Element;
  at: At;
  rows: readonly Row[];
}

/** The attributes that say a kind of thing by the start of their name. */
function bindNamed(b: Binding, { el, at, rows }: Bind, a: Written) {
  if (a.name.startsWith(ATTR_PREFIX)) bindFill(b, el, a, rows);
  else if (a.name.startsWith(MARK_PREFIX)) bindMark(b, el, a);
  else if (a.name.startsWith('data-bind-'))
    el.setAttribute(`data-${a.name.slice('data-bind-'.length)}`, String(Boolean(read(b, el, 'shape', a.value, at))));
}

function bindAttribute(b: Binding, to: Bind, a: Written) {
  const { el, at } = to;
  if (a.name === TEXT_ATTR) {
    if (el.hasAttribute('data-each'))
      throw new DesignError(`${TEXT_ATTR}="${a.value}" in ${b.p.screenPath} would replace the rows of its data-each`);
    bindText(b, el, a.value, at);
  } else if (a.name === 'data-v') (el as HTMLInputElement).value = String(read(b, el, 'value', a.value, at) ?? '');
  else if (a.name === 'data-when') bindWhen(b, el, a.value);
  else if (a.name === VARS_ATTR) setVars(el as HTMLElement, found(b, el, 'shape', a.value, at));
  else bindNamed(b, to, a);
}

function bindNode(b: Binding, root: Element, rows: readonly Row[], bindings?: Element[]) {
  for (const el of bindings ?? [root, ...root.querySelectorAll('*')]) {
    if (b.done.has(el)) continue;
    b.done.add(el);
    const names = el.getAttributeNames().filter(binds);
    if (!names.length) continue;
    const to = { el, at: atOf(el, rows.at(-1)), rows };
    const attributes = names.map((name) => ({ name, value: el.getAttribute(name) ?? '' }));
    for (const a of attributes) bindAttribute(b, to, a);
  }
}

/** The lists at and under `root` that are in no other list under it. */
const outerLists = (root: Element): Element[] =>
  root.hasAttribute('data-each')
    ? [root]
    : [...root.querySelectorAll('[data-each]')].filter((el) => !el.parentElement?.closest('[data-each]'));

/** A list's items: a list in a row reads the row's own, else the fixture's, as any key there does. */
function itemsOf(b: Binding, list: Element, rows: readonly Row[]): unknown[] {
  const key = list.getAttribute('data-each') ?? '';
  if (rows.length > 1)
    throw new DesignError(`data-each="${key}": a list may hold lists, but those hold no further list`);
  const row = rows.at(-1);
  const items = read(b, list, 'shape', key, row ? atOf(list, row) : outOfRows(list)) ?? [];
  if (!Array.isArray(items)) throw new DesignError(`data-each="${key}": the value is not a list`);
  if (items.length > ROWS_MAX) throw new DesignError(`data-each="${key}": more than ${ROWS_MAX} items`);
  // The rows of inner lists multiply, so they are counted together.
  if (row && (b.inner += items.length) > ROWS_MAX)
    throw new DesignError(`data-each="${key}": the lists inside rows have more than ${ROWS_MAX} items together`);
  return items;
}

/** One row's copy: its number, the ids its list has given, and the rows it is in with its own. */
interface Copy {
  i: number;
  ids: Set<string>;
  rows: readonly Row[];
}

/** One row's copy of one element of a list: its ids, its inner lists, then what it binds. */
function bindRow(b: Binding, copy: Element, { i, ids, rows }: Copy) {
  for (const el of [copy, ...copy.querySelectorAll('[data-id]')]) {
    const id = el.getAttribute('data-id');
    if (id !== null) el.setAttribute('data-id', `${id}.${i}`);
  }
  // A component's ids in a row are each row's own; an inner list's rows take theirs as they are made.
  const own = [copy, ...copy.querySelectorAll('[' + FILE + ']')].filter(
    (el) => el.hasAttribute(FILE) && (el === copy || !el.parentElement?.closest('[data-each]')),
  );
  ownIds(own, ids);
  for (const list of outerLists(copy)) bindList(b, list, rows, ids);
  bindNode(b, copy, rows);
}

/** One copy of a list's markup per item; element ids get the item's index so they stay unique. The
    list element itself is bound with what is around it, so its own attributes work too. */
function bindList(b: Binding, list: Element, rows: readonly Row[], ids: Set<string>, templates = [...list.children]) {
  const items = itemsOf(b, list, rows);
  const chain = chainOf(list);
  if (list.hasChildNodes()) list.replaceChildren();
  items.forEach((item: unknown, i) => {
    for (const template of templates) {
      const copy = template.cloneNode(true) as Element;
      bindRow(b, copy, { i, ids, rows: [...rows, { item, chain }] });
      list.append(copy);
    }
  });
}

function bind(b: Binding, root: Element, targets?: Targets) {
  const lists = targets?.lists ?? outerLists(root);
  lists.forEach((list, i) => bindList(b, list, [], new Set<string>(), targets?.rows[i]));
  bindNode(b, root, [], targets?.bindings);
}

/** Opens what the state opens, and answers how to close it again. */
function start(p: LoadPayload): () => void {
  if (p.open === null) return () => undefined;
  const el = openTarget(document.body, p.screenPath, p.open);
  if (!el) throw new DesignError(NO_TARGET(p.open));
  const close = asWas(el, ['data-open']);
  el.setAttribute('data-open', '');
  return close;
}

/** Shows the page drawn in another state: what the last one did is undone first. False where the
    screen lacks what that state opens, which a drawing says. */
export function restate(p: LoadPayload, drawn: ByState): boolean {
  drawn.close();
  for (let i = drawn.effects.length - 1; i >= 0; i -= 1) drawn.effects[i]?.undo();
  for (const effect of drawn.effects) effect.apply(statesOn(p));
  return attempt(() => (drawn.close = start(p))) === null;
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

/** Puts the new page in place of the old. A thumbnail's old page is then taken apart: whatever in
    the browser still holds one of its elements holds that element alone, not the whole page. */
function replacePage(nodes: NodeListOf<ChildNode>, still: boolean) {
  const old = still ? [...document.body.querySelectorAll('*')] : [];
  document.body.replaceChildren(...nodes);
  // Children before their parents, and out of the document, where no style is worked out again.
  for (let i = old.length - 1; i >= 0; i -= 1) if (old[i]?.firstChild) old[i]?.replaceChildren();
}

export const NO_TARGET = (id: string) => `states.json opens an element with data-id ${id}, and the screen has none.`;

/** Why what a state opens cannot be opened on a page that reads otherwise; null when it can. */
export const unopened = (root: Element, screenPath: string, open: string | null): string | null =>
  open === null || openTarget(root, screenPath, open) ? null : NO_TARGET(open);

/** Why a page would not draw, tried on a copy that is never shown; null when it would. */
export function reasonOf(p: LoadPayload, root: Element, parse: (source: string) => ParentNode): string | null {
  const b: Binding = { p, done: new WeakSet<Element>(), reads: [], effects: [], inner: 0, unsure: false };
  const failed = attempt(() => {
    expand({ components: p.components, screenPath: p.screenPath, parse }, root);
    for (const el of root.querySelectorAll(BANNED)) el.remove();
    bind(b, root);
  });
  return failed ?? unopened(root, p.screenPath, p.open);
}

/** Draws the screen in place; answers the reason it failed, or null, what it read of the content
    and what it did for its state. What could be drawn before a failure stays on screen. */
export function draw(
  p: LoadPayload,
  templates?: Templates,
  lap: (name: string) => void = () => undefined,
): { reason: string | null; reads: Read[]; byState: ByState | null; partial: boolean } {
  document.documentElement.setAttribute('data-skin', p.skin);
  setStyles(tokensCss(p.tokens) + p.css);
  keepFor(p);
  adoptStyles(p.components, !!templates);
  const b: Binding = { p, done: new WeakSet<Element>(), reads: [], effects: [], inner: 0, unsure: false };
  lap('styles');
  let cached = templates?.clone(p);
  const root = cached?.root ?? parseBody(p.screen);
  lap(cached ? 'clone' : 'parse');
  const drawn = attempt(() => {
    if (!cached) {
      unstamp(root);
      expand({ components: p.components, screenPath: p.screenPath, parse: componentBody }, root);
      for (const el of root.querySelectorAll(BANNED)) el.remove();
      lap('expand');
      if (templates && drawnBefore(p)) cached = templates.remember(p, root);
      lap('remember');
    }
    bind(b, root, cached);
  });
  lap('bind');
  const partial = drawn === null && templates?.compact(root, p, lap) === true;
  replacePage(root.childNodes, p.still === true);
  lap('replace');
  showCells(document.body);
  let close: () => void = () => undefined;
  const reason = drawn ?? attempt(() => (close = start(p)));
  // What a list's own markup was bound to is not on the page.
  const effects = b.effects.filter((effect) => effect.el.isConnected);
  lap('open');
  return { reason, partial, reads: b.reads, byState: b.unsure ? null : { effects, close } };
}

export const render = (p: LoadPayload): string | null => draw(p).reason;
