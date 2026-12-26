/* What Inspect says of a part from the design's files: the limits its content has, what it opens,
   and, for a component, where else it is used. */
import { BACK } from '@beetle-design/contracts/links';
import { defaultState, placeOf } from './usePlay.js';
import { chainOf, FILE } from '../../../frame/expand.js';
import type { Anchor } from '../../../frame/protocol.js';
import type { PartDetail, PartRow } from '../../../frame/parts-protocol.js';
import { drawnAt, inRow, listAround, under } from './drawn.js';
import { elementIn } from './elements.js';
import { parseMarkup } from './markup.js';
import { stateName, titleOf, type Design } from './model.js';
import { partName } from './partName.js';

const member = (from: unknown, name: string): unknown =>
  from && typeof from === 'object' && Object.hasOwn(from, name) ? Reflect.get(from, name) : undefined;

/** The schema of a content key; inside a list, of its rows. */
function schemaOf(design: Design, key: string, list: string | null | undefined): unknown {
  const walk = (from: unknown, path: string) =>
    path.split('.').reduce((at, name) => member(member(at, 'properties'), name), from);
  const row = list ? walk(design.schema, list) : undefined;
  return walk(member(row, 'items'), key) ?? walk(design.schema, key);
}

const content = (label: string, value: string): PartRow => ({
  group: 'Content',
  label,
  value,
  token: null,
  swatch: null,
  loose: false,
});

const limit = (label: string, most: unknown, unit: string) =>
  content(label, typeof most === 'number' ? `${most}${unit}` : 'no limit');

/** An element where the screen draws it, which says the `data` it reads; else as its file has it. */
const placed = (design: Design, anchor: Anchor, screen: string) =>
  drawnAt(design, anchor, screen)[0]?.el ?? elementIn(design, anchor);

/** What the schema allows the text or field. */
function textRows(design: Design, el: Element): PartRow[] {
  const key = el.getAttribute('data-k') ?? el.getAttribute('data-v');
  if (!key) return [];
  const list = listAround(el);
  const schema = (list && schemaOf(design, inRow(el, key), list)) || schemaOf(design, under(chainOf(el), key), null);
  const allowed = member(schema, 'enum');
  if (Array.isArray(allowed)) return [content('Allowed', allowed.join(', ').slice(0, 200))];
  return [limit('Longest', member(schema, 'maxLength'), ' characters')];
}

function limitRows(design: Design, anchor: Anchor, screen: string): PartRow[] {
  const el = placed(design, anchor, screen);
  if (!el) return [];
  const list = el.getAttribute('data-each');
  if (!list) return textRows(design, el);
  return [limit('Most rows', member(schemaOf(design, under(chainOf(el), list), undefined), 'maxItems'), '')];
}

/** "Task detail", "Inbox, menu open", or "Back". */
function goesTo(design: Design, written: string): string {
  if (written === BACK) return 'Back';
  const place = placeOf(design, written);
  if (!place) return written;
  const plain = place.state === defaultState(place.screen);
  return plain ? place.screen.title : `${place.screen.title}, ${stateName(place.state.id)}`;
}

/** The frame's rows with the content's limits added, and what a press opens named. */
export function inspectRows(design: Design, detail: PartDetail, screen: string, profile: string): PartRow[] {
  const { rows: drawn } = detail;
  const named = drawn.map((row) => {
    if (row.label === 'Goes to') return { ...row, value: goesTo(design, row.value) };
    if (row.label !== 'Opens') return row;
    // A trigger in a component means its own use's element first.
    const file = `screens/${screen}.html`;
    const use = detail.id.includes('/') ? detail.id.slice(0, detail.id.lastIndexOf('/') + 1) : '';
    const near = partName(design, { file, id: `${use}${row.value}` }, profile, screen);
    const name = near ?? partName(design, { file, id: row.value }, profile, screen);
    return { ...row, value: name ?? `el:${row.value}` };
  });
  return [...named, ...limitRows(design, detail, screen)];
}

export interface Uses {
  component: string;
  total: number;
  screens: { title: string; places: number }[];
}

/** How many of one screen's uses there are, a list's use once for each row of the fixture. */
function usesIn(design: Design, html: string, component: string, profile: string): number {
  const uses = [...parseMarkup(html).querySelectorAll(`bd-use[name="${CSS.escape(component)}"]`)];
  return uses.reduce((sum, use) => {
    const list = use.closest('[data-each]')?.getAttribute('data-each');
    if (!list) return sum + 1;
    const items = list.split('.').reduce(member, design.fixtures[profile] as unknown);
    return sum + (Array.isArray(items) ? items.length : 1);
  }, 0);
}

export function usesOf(design: Design, anchor: Anchor, profile: string): Uses | undefined {
  const file = elementIn(design, anchor)?.getAttribute(FILE) ?? anchor.file;
  const component = /^components\/(.+)\.html$/.exec(file)?.[1];
  if (!component) return undefined;
  const screens = Object.entries(design.html)
    .map(([id, html]) => ({ title: titleOf(id), places: usesIn(design, html, component, profile) }))
    .filter((s) => s.places > 0);
  return { component, total: screens.reduce((sum, s) => sum + s.places, 0), screens };
}
