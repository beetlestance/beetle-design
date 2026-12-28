/* A screen's markup with its components in place as the frame places them (frame/expand.ts), to be
   read and never shown: which element came from which file, and what content it reads. */
import { finder } from '../../../frame/address.js';
import { chainOf, expand } from '../../../frame/expand.js';
import type { Anchor } from '../../../frame/protocol.js';
import { parseComponent, parseMarkup } from './markup.js';
import type { Design } from './model.js';

/** One element as a screen draws it. */
export interface Drawn {
  screen: string;
  el: Element;
  /** The `data` of the uses around it. */
  chain: string[];
}

const screens = new WeakMap<Design, Map<string, Element>>();

export function drawnScreen(design: Design, screen: string): Element {
  const cache = screens.get(design) ?? new Map<string, Element>();
  screens.set(design, cache);
  let root = cache.get(screen);
  if (!root) {
    root = parseMarkup(design.html[screen] ?? '');
    // Every part of a folder's states together, which are never drawn so.
    const most = design.folders?.pages[screen] ? { most: Infinity } : {};
    const source = { components: design.components, screenPath: `screens/${screen}.html`, ...most };
    expand({ ...source, parse: parseComponent, lenient: true }, root);
    cache.set(screen, root);
  }
  return root;
}

const finders = new WeakMap<Element, ReturnType<typeof finder>>();

/** Where a screen, or any screen, draws an element of a design (frame/address.ts). */
export function drawnAt(design: Design, anchor: Anchor, screen?: string): Drawn[] {
  const names = screen !== undefined && Object.hasOwn(design.html, screen) ? [screen] : Object.keys(design.html);
  return names.flatMap((name) => {
    const root = drawnScreen(design, name);
    const find = finders.get(root) ?? finder(root, `screens/${name}.html`);
    finders.set(root, find);
    return find(anchor).map((el) => ({ screen: name, el, chain: chainOf(el) }));
  });
}

/** The content key as a whole: the key under the `data` around it. */
export const under = (chain: readonly string[], key: string) => [...chain, key].join('.');

/** The full key of the list an element is in, or is; null outside a list. */
export function listAround(el: Element): string | null {
  const list = el.closest('[data-each]');
  return list ? under(chainOf(list), list.getAttribute('data-each') ?? '') : null;
}

/** A key as an element in a list's row names it: without the `data` the list is already under. */
export function inRow(el: Element, key: string): string {
  const list = el.closest('[data-each]');
  return under(list ? chainOf(el).slice(chainOf(list).length) : chainOf(el), key);
}
