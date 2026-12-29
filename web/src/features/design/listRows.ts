/* Which row of a list a comment is on. A list's rows share one address, so a comment keeps the row's
   number and the start of its own text; on a later version the row is found by the text, whole or
   for the most part, and on other content by the number. Read from a version's markup and fixtures, the same way both times. */
import type { DesignComment } from '@beetle-design/contracts';
import { chainOf } from '../../../frame/expand.js';
import type { Anchor } from '../../../frame/protocol.js';
import { drawnAt, inRow, under } from './drawn.js';
import { contentAt } from './folders.js';
import type { Design } from './model.js';

export type ListRow = NonNullable<DesignComment['element']['row']>;

/** The longest text a comment keeps of a row (the contract's). */
const TEXT = 80;

export interface Listed {
  /** The list's content key, such as tasks. */
  key: string;
  /** What each row says of its own, in order; empty for a row that shows none. */
  texts: string[];
  /** The element is the row itself, not something in it. */
  whole: boolean;
}

/** Where to read a list: a screen that draws it, and the content set it is filled from. */
export interface ListLook {
  screen: string;
  profile: string;
  /** The state seen, whose own data may say other rows. */
  state?: string;
}

const at = (value: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (from, k) => (from && typeof from === 'object' && Object.hasOwn(from, k) ? Reflect.get(from, k) : undefined),
      value,
    );

/** The rows the page draws: the content set's, else the schema's default. */
function itemsOf(design: Design, { screen, profile, state }: ListLook, key: string): unknown[] {
  const fixture =
    contentAt(design, screen, profile, state) ?? contentAt(design, screen, design.file.profiles[0]?.id ?? '', state);
  const items = at(fixture, key) ?? at(design.schema, `properties.${key.replaceAll('.', '.properties.')}.default`);
  return Array.isArray(items) ? (items as unknown[]) : [];
}

/** The outermost list an element is a row of, or is in a row of: rows of a list inside a row are
    not told apart. */
function outerListOf(el: Element): Element | null | undefined {
  let list = el.parentElement?.closest('[data-each]');
  for (let at = list; at; at = at.parentElement?.closest('[data-each]')) list = at;
  return list;
}

/** The list an element is a row of, or is in a row of; undefined outside a list. */
export function listedAt(design: Design, anchor: Anchor, look: ListLook): Listed | undefined {
  const el = drawnAt(design, anchor, look.screen)[0]?.el;
  const list = el && outerListOf(el);
  if (!el || !list) return undefined;
  let row = el;
  while (row.parentElement && row.parentElement !== list) row = row.parentElement;
  const key = under(chainOf(list), list.getAttribute('data-each') ?? '');
  const own = [row, ...row.querySelectorAll('[data-text]')].filter(
    (node) => node.parentElement?.closest('[data-each]') === list,
  );
  const shown = own.flatMap((node) => {
    const own = node.getAttribute('data-text');
    return own === null ? [] : [inRow(node, own)];
  });
  const said = (item: unknown) =>
    shown
      .map((k) => at(item, k))
      .filter((v) => typeof v === 'string' || typeof v === 'number')
      .join(' · ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, TEXT)
      .trim();
  return { key, texts: itemsOf(design, look, key).map(said), whole: row === el };
}

/** The element a new comment keeps: with its row, counted from 0, when it is in a list. */
export function withRow<T extends Anchor>(design: Design, element: T, look: ListLook, index?: number | null) {
  const listed = index == null ? undefined : listedAt(design, element, look);
  if (!listed || index == null) return element;
  const text = listed.texts[index];
  return { ...element, row: { number: index + 1, ...(text && { text }) } };
}

const wordsOf = (text: string) => new Set(text.split(/[\s·]+/).filter(Boolean));

/** How much of two rows' words are the same, from 0 to 1. */
function alike(one: string, other: string): number {
  const [a, b] = [wordsOf(one), wordsOf(other)];
  return [...a].filter((word) => b.has(word)).length / Math.max(1, a.size, b.size);
}

/** Where the row is now, counted from 0: the one with its text, the nearest its number when several
    have it; on the content it was made on (`sameContent`), else the one with most of its words, so
    that an edited row is followed and a removed one is not taken for the row in its place. On other
    content, and for a row without text, the one at its number. Undefined when there is none. */
export function rowIn(listed: Listed | undefined, { number, text }: ListRow, sameContent: boolean): number | undefined {
  if (!listed) return undefined;
  const was = number - 1;
  const closeness = (t: string) => (t === text ? 1 : text && sameContent ? alike(t, text) : 0);
  const [best] = listed.texts
    .map((t, i) => ({ i, close: closeness(t) }))
    .filter(({ close }) => close > 0.5)
    .sort((a, b) => b.close - a.close || Math.abs(a.i - was) - Math.abs(b.i - was));
  if (best) return best.i;
  return !(text && sameContent) && was < listed.texts.length ? was : undefined;
}

const singular = (word: string) =>
  word
    .replace(/ies$/, 'y')
    .replace(/(ss|x|ch|sh)es$/, '$1')
    .replace(/([^s])s$/, '$1');

/** "Task row 3", from the list's key. */
export function rowSaid({ key }: Listed, number: number): string {
  const word = (key.split('.').at(-1) ?? '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll(/[-_]/g, ' ')
    .toLowerCase();
  const name = singular(word);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} row ${number}`;
}

/** "On Task row 3", or for something in the row "On the Done checkbox in Task row 3". */
export const onRowSaid = (said: string, listed: Listed, number: number) =>
  listed.whole ? `On ${rowSaid(listed, number)}` : `${said} in ${rowSaid(listed, number)}`;
