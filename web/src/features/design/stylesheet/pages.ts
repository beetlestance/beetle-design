/* The Stylesheet's pages, read from a design's own files: tokens.json, styles/motion.css, the kinds of
   components/icon.html and the components marked as artwork. Only pages that hold something are
   listed. Pure. */
import { aliasOf, iconKinds, stylePageOf, tokenValue, type StylePage } from '@beetle-design/contracts';
import { isPiece, kindsNamed } from '../componentUses.js';
import { parseComponent } from '../markup.js';
import type { Design } from '../model.js';

export type PageId = StylePage | 'icons' | 'artwork';

export interface Item {
  /** As the design names it: a token, a motion, an icon's kind or a component; a drawing of one of
      a component's kinds is "component · kind". */
  name: string;
  /** An artwork's component and, where it has kinds, which this drawing is. */
  drawing?: { component: string; kind?: string };
  /** What is held against the version before. */
  said: string;
  /** A token's value in the theme asked for. */
  value?: string;
  /** The token it points at, where it has no value of its own. */
  of?: string;
  /** How often the design reads it. */
  used?: number;
  /** A motion written in styles/motion.css, with the `animation` value a rule uses it by. */
  motion?: { as: string | undefined };
}

export interface Page {
  id: PageId;
  title: string;
  /** "12 tokens". */
  holds: string;
  items: Item[];
  /** A file the whole page is drawn from. */
  file?: string;
}

/** The component whose kinds are the icons. */
export const ICON = 'icon';

const PAGES: [PageId, string, string][] = [
  ['colours', 'Colours', 'token'],
  ['type', 'Type', 'token'],
  ['spacing', 'Spacing', 'token'],
  ['radius', 'Radius', 'token'],
  ['shadow', 'Shadow', 'token'],
  ['motion', 'Motion', 'motion'],
  ['icons', 'Icons', 'icon'],
  ['artwork', 'Artwork', 'drawing'],
];

/** `color.accent-ink` is `--color-accent-ink`. */
export const variableOf = (token: string) => `--${token.replaceAll('.', '-')}`;

const comments = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g;

const iconSource = (design: Design): string =>
  Object.hasOwn(design.components, ICON) ? (design.components[ICON] as string) : '';

/** Each icon with what is written for it alone, by which its change is told. */
function iconItems(design: Design, icons: string[]): Item[] {
  const content = parseComponent(iconSource(design)).querySelector('template')?.content;
  const marked = [...(content?.querySelectorAll('[data-kind]') ?? [])];
  return icons.map((name) => {
    const own = marked.filter((el) => el.getAttribute('data-kind')?.split(/\s+/).includes(name));
    return { name, said: own.map((el) => el.outerHTML).join('') };
  });
}

function isArtwork(source: string): boolean {
  if (!source.includes('data-piece')) return false;
  const template = parseComponent(source).querySelector('template');
  const marked = [template, template?.content.firstElementChild];
  return marked.some((el) => el?.getAttribute('data-piece') === 'artwork');
}

/** What one kind's drawing is made of: the file without the elements of other kinds. */
function saidOfKind(source: string, kind: string): string {
  const own = parseComponent(source).cloneNode(true) as HTMLElement;
  const content = own.querySelector('template')?.content;
  for (const el of content?.querySelectorAll('[data-kind]') ?? [])
    if (!el.getAttribute('data-kind')?.split(/\s+/).includes(kind)) el.remove();
  return own.innerHTML.replace(/\s+/g, ' ').replace(/> </g, '><');
}

/** A drawing for each kind of an artwork, read as the icons' are; one for a file without kinds. */
function artworkItems(design: Design, component: string): Item[] {
  const source = design.components[component] as string;
  const kinds = iconKinds(source, kindsNamed(source));
  if (kinds.length === 0) return [{ name: component, drawing: { component }, said: source }];
  return kinds.map((kind) => ({
    name: `${component} · ${kind}`,
    drawing: { component, kind },
    said: saidOfKind(source, kind),
  }));
}

const sorted = new WeakMap<Design, { artwork: string[]; icons: string[] }>();

function piecesOf(design: Design) {
  const found = sorted.get(design) ?? {
    artwork: Object.keys(design.components)
      .filter((name) => isArtwork(design.components[name] as string))
      .sort(),
    icons: iconKinds(iconSource(design), kindsNamed(iconSource(design))),
  };
  sorted.set(design, found);
  return found;
}

/** The Stylesheet page that shows this component, which Components then does not list. */
export function pageOfComponent(design: Design, name: string): PageId | undefined {
  const { artwork, icons } = piecesOf(design);
  if (artwork.includes(name)) return 'artwork';
  return name === ICON && icons.length > 0 ? 'icons' : undefined;
}

/** The components people look at as components: no pieces, icons or artwork. */
export const listedComponents = (design: Design): string[] =>
  Object.keys(design.components).filter((name) => !isPiece(design, name) && !pageOfComponent(design, name));

/** How often each custom property is read, by the design's files and by its other tokens. */
function readsOf(design: Design): Map<string, number> {
  const { all, skins } = design.tokens;
  const texts = [design.css, ...Object.values(design.components), ...Object.values(design.html)];
  const values = [all, ...Object.values(skins)].flatMap((set) => Object.values(set));
  const reads = new Map<string, number>();
  for (const text of [...texts, ...new Set(values)])
    for (const [, name = ''] of text.matchAll(/var\(\s*(--[\w-]+)/g)) reads.set(name, (reads.get(name) ?? 0) + 1);
  return reads;
}

/** Each `@keyframes` of the css, by name, with its whole block. */
function keyframesIn(css: string): Map<string, string> {
  const text = css.replace(comments, ' ');
  const found = new Map<string, string>();
  for (const match of text.matchAll(/@keyframes\s+["']?(-?[A-Za-z_][\w-]*)["']?\s*\{/g)) {
    let end = match.index + match[0].length;
    for (let depth = 1; depth > 0 && end < text.length; end += 1)
      depth += Number(text[end] === '{') - Number(text[end] === '}');
    found.set(match[1] as string, text.slice(match.index, end));
  }
  return found;
}

/** The `animation` value the design first uses a motion by, so that it plays as it does there. */
function usedAs(texts: string[], name: string): string | undefined {
  const rule = new RegExp(`(?<![-\\w])animation\\s*:\\s*([^;{}<]*(?<![-\\w])${name}(?![-\\w])[^;{}<]*)`);
  for (const text of texts) {
    const found = rule.exec(text);
    if (found) return found[1]?.replace(/!\s*important/i, '').trim();
  }
  return undefined;
}

function motionItems(design: Design, motionCss: string): Item[] {
  const texts = [design.css, ...Object.values(design.components)].map((t) => t.replace(comments, ' '));
  return [...keyframesIn(motionCss)].map(([name, said]) => ({ name, said, motion: { as: usedAs(texts, name) } }));
}

const size = (value: string | undefined) => Number.parseFloat(value ?? '') || 0;

function tokenItem({ tokens: { all, skins } }: Design, name: string, skin: string, reads: Map<string, number>): Item {
  const set = { ...all, ...skins[skin] };
  const written = set[name] ?? '';
  const value = tokenValue(set, name) ?? '';
  const said = JSON.stringify([all[name], ...Object.entries(skins).map(([id, set]) => [id, set[name]])]);
  const of = aliasOf(written);
  return { name, said, value, ...(of === undefined ? {} : { of }), used: reads.get(variableOf(name)) ?? 0 };
}

function tokenItems(design: Design, skin: string): Map<PageId, Item[]> {
  const { all, skins } = design.tokens;
  const reads = readsOf(design);
  const names = new Set([...Object.keys(all), ...Object.values(skins).flatMap((set) => Object.keys(set))]);
  const pages = new Map<PageId, Item[]>();
  for (const name of names) {
    const page = stylePageOf(name);
    if (page) pages.set(page, [...(pages.get(page) ?? []), tokenItem(design, name, skin, reads)]);
  }
  // Steps read from small to large, however the file has them.
  for (const id of ['spacing', 'radius'] as const) pages.get(id)?.sort((a, b) => size(a.value) - size(b.value));
  return pages;
}

const made = new WeakMap<Design, Map<string, Page[]>>();

/** The pages that hold something, in their one order, with the token values of `skin`. */
export function pagesOf(design: Design, skin: string): Page[] {
  const mine = made.get(design) ?? new Map<string, Page[]>();
  made.set(design, mine);
  const found = mine.get(skin) ?? read(design, skin);
  mine.set(skin, found);
  return found;
}

function read(design: Design, skin: string): Page[] {
  const items = tokenItems(design, skin);
  const { artwork, icons } = piecesOf(design);
  items.set('motion', [...(items.get('motion') ?? []), ...motionItems(design, design.motion)]);
  items.set('icons', iconItems(design, icons));
  items.set(
    'artwork',
    artwork.flatMap((name) => artworkItems(design, name)),
  );
  return PAGES.flatMap(([id, title, one]) => {
    const held = items.get(id) ?? [];
    if (held.length === 0) return [];
    const holds = `${held.length} ${held.length === 1 ? one : `${one}s`}`;
    const file = id === 'icons' ? design.components[ICON] : undefined;
    return [{ id, title, holds, items: held, ...(file === undefined ? {} : { file }) }];
  });
}

/** The items of a page that are not as they were: all of them where the version before has no such
    page, or cannot be read. */
export function changedIn(page: Page, before: Page | undefined): Set<string> {
  const was = new Map(before?.items.map((item) => [item.name, item.said]));
  return new Set(page.items.filter((item) => was.get(item.name) !== item.said).map((item) => item.name));
}

export const pageChanged = (page: Page, before: Page | undefined) =>
  changedIn(page, before).size > 0 || page.items.length !== before?.items.length || page.file !== before.file;
