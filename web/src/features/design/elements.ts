/* A version's markup by element, for naming what a comment is pinned to or a change touched. Parsed
   on demand in the browser and never put on the page. */
import { usedBy } from '@beetle-design/contracts/attributes';
import type { Anchor } from '../../../frame/protocol.js';
import { flatPath } from '@beetle-design/contracts/folders';
import { drawnAt } from './drawn.js';
import { parseMarkup } from './markup.js';
import type { Design } from './model.js';

const parsed = new WeakMap<Design, Map<string, ParentNode | undefined>>();

function sourceOf(design: Design, file: string): string | undefined {
  const [folder, name = ''] = flatPath(file)
    .replace(/\.html$/, '')
    .split('/');
  const files = folder === 'components' ? design.components : design.html;
  return Object.hasOwn(files, name) ? files[name] : undefined;
}

function rootOf(design: Design, file: string): ParentNode | undefined {
  const cache = parsed.get(design) ?? new Map<string, ParentNode | undefined>();
  parsed.set(design, cache);
  if (!cache.has(file)) {
    const source = sourceOf(design, file);
    cache.set(file, source === undefined ? undefined : parseMarkup(source));
  }
  return cache.get(file);
}

/** The element an anchor names. An address, or a screen's id that is now a use, is found where the
    screen draws it; else in its file, a component's template or beside it, such as its `<style>`. */
export function elementIn(design: Design, anchor: Anchor): Element | null {
  const written = writtenIn(design, anchor);
  const screen = /^screens\/(.+)\.html$/.exec(anchor.file)?.[1];
  if (screen === undefined || (written && usedBy(written.localName) === undefined)) return written;
  return drawnAt(design, anchor, screen)[0]?.el ?? written;
}

function writtenIn(design: Design, { file, id }: Anchor): Element | null {
  const page = rootOf(design, file);
  const selector = `[data-id="${CSS.escape(id)}"]`;
  return page?.querySelector('template')?.content.querySelector(selector) ?? page?.querySelector(selector) ?? null;
}

const selector = (el: Element) => [el.localName, ...el.classList].slice(0, 4).join('.');

/** "button.btn.primary", or "li.setting > span" for an element with no class of its own. */
export function tagOf(design: Design, anchor: Anchor): string | undefined {
  const el = elementIn(design, anchor);
  if (!el) return undefined;
  const parent = el.parentElement;
  return el.classList.length === 0 && parent?.classList.length ? `${selector(parent)} > ${el.localName}` : selector(el);
}

export const percent = (n: number) => Math.round(n * 100);
