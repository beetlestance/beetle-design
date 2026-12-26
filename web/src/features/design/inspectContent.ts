/* What Inspect says of a part from the design's files: the limits its content has, what it opens,
   and which component draws it. */
import { BACK } from '@beetle-design/contracts/links';
import { defaultState, placeOf } from './usePlay.js';
import { chainOf, FILE, USE } from '../../../frame/expand.js';
import type { Anchor } from '../../../frame/protocol.js';
import type { PartDetail, PartRow } from '../../../frame/parts-protocol.js';
import { isPiece } from './componentUses.js';
import { drawnAt, inRow, listAround, under } from './drawn.js';
import { elementIn } from './elements.js';
import { stateName, type Design } from './model.js';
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

const componentIn = (file: string): string | undefined => /^components\/(.+)\.html$/.exec(file)?.[1];

/** The component that draws a part, and the address of its use; a piece is passed over for the
    component around it. Undefined for the screen's own. */
export function componentAt(design: Design, anchor: Anchor): { name: string; use: string | null } | undefined {
  let el = elementIn(design, anchor);
  let name = componentIn(el?.getAttribute(FILE) ?? anchor.file);
  if (name !== undefined && isPiece(design, name)) {
    el = around(design, el);
    name = componentIn(el?.getAttribute(FILE) ?? '');
  }
  return name === undefined ? undefined : { name, use: el?.getAttribute(USE) ?? null };
}

/** The nearest element around one that a component, not a piece, draws. What lies between may be the
    screen's own markup, filling a component's slot. */
function around(design: Design, from: Element | null): Element | null {
  for (let el = from?.parentElement ?? null; el; el = el.parentElement) {
    const name = componentIn(el.getAttribute(FILE) ?? '');
    if (name !== undefined && !isPiece(design, name)) return el;
  }
  return null;
}
