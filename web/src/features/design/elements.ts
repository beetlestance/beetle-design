/* A version's markup by element, for naming what a comment is pinned to or a change touched. Parsed
   on demand in the browser and never put on the page. */
import type { Anchor } from '../../../frame/protocol.js';
import { parseMarkup } from './markup.js';
import type { Design } from './model.js';

const parsed = new WeakMap<Design, Map<string, ParentNode | undefined>>();

function sourceOf(design: Design, file: string): string | undefined {
  const [folder, name = ''] = file.replace(/\.html$/, '').split('/');
  const files = folder === 'components' ? design.components : design.html;
  return Object.hasOwn(files, name) ? files[name] : undefined;
}

function rootOf(design: Design, file: string): ParentNode | undefined {
  const cache = parsed.get(design) ?? new Map<string, ParentNode | undefined>();
  parsed.set(design, cache);
  if (!cache.has(file)) {
    const source = sourceOf(design, file);
    const body = source === undefined ? undefined : parseMarkup(source);
    cache.set(file, body?.querySelector('template')?.content ?? body ?? undefined);
  }
  return cache.get(file);
}

export const elementIn = (design: Design, { file, id }: Anchor): Element | null =>
  rootOf(design, file)?.querySelector(`[data-id="${CSS.escape(id)}"]`) ?? null;

const selector = (el: Element) => [el.localName, ...el.classList].slice(0, 4).join('.');

/** "button.btn.primary", or "li.setting > span" for an element with no class of its own. */
export function tagOf(design: Design, anchor: Anchor): string | undefined {
  const el = elementIn(design, anchor);
  if (!el) return undefined;
  const parent = el.parentElement;
  return el.classList.length === 0 && parent?.classList.length ? `${selector(parent)} > ${el.localName}` : selector(el);
}

/** The element's name in a list: "el:nb button.btn.primary", a component's also naming it. */
export function elementLabel(design: Design, anchor: Anchor): string {
  const component = /^components\/(.+)\.html$/.exec(anchor.file)?.[1];
  return [`el:${anchor.id}`, tagOf(design, anchor), component && `in ${component}`].filter(Boolean).join(' ');
}

export const percent = (n: number) => Math.round(n * 100);
