/* A component alone on a page, or a sheet's components one under another: each kind drawn from one
   real use, side by side, and the way between an element of that page and the element of the
   component's file. */
import type { Anchor, Hit, LoadPayload } from '../../../frame/protocol.js';
import { parseMarkup } from './markup.js';
import { firstDrawable, trialOf, whyNot, withSchema, type Resolved } from './componentResolve.js';
import { sampleContent, SAMPLE_KEYS, sampleKinds } from './componentSample.js';
import { templateRoot, variantSaid, type ComponentUses, type Kind, type Sample } from './componentUses.js';
import { elementIn } from './elements.js';
import { screenUnder, titleOf, type Design, type ScreenDef, type StateDef } from './model.js';
import { defaultState } from './places-named.js';

/** The page's own name; no screen of a design can take it. */
const PAGE = 'bd component';
export const BOARD_FILE = `screens/${PAGE}.html`;

/** Kinds of a component drawn at once, all the icons of a set; the rest are only counted. */
export const MOST_KINDS = 200;

/** Space around the kinds, and between them. */
export const EDGE = 32;
const GAP = 24;
/** Between two components of a sheet, across and down. */
const BETWEEN = '40px 32px';

/** The narrowest a kind's cell is: alone, and on a sheet, where it starts its column. */
const NARROWEST = 120;
const NARROWEST_ON_SHEET = 64;
/** The narrowest a sheet's column is, as it is seen. */
const COLUMN = 220;

/** Parts asked for, to see how far the drawings reach: of each kind, and of the whole page, so that
    a big sheet stays light. */
const MOST_PARTS = 40;
const MOST_ASKED = 1000;

/** A kind of a component and the use it is drawn from. */
export type Drawn = Kind & { component: string; sample: Sample };

/** A component on the page. */
export interface Group {
  name: string;
  /** It has more than one kind, so each says which it is. */
  several: boolean;
  /** How many more kinds there are than are drawn, how many cannot be drawn and why the first of
      those cannot. */
  more: number;
  broken: number;
  reason: string | null;
  /** Which of the page's kinds are its own. */
  from: number;
  count: number;
}

export interface Staged {
  /** The design with the page added. */
  design: Design;
  screen: ScreenDef;
  state: StateDef;
  fixture: Record<string, unknown>;
  /** The sheet's title; undefined for a component alone. */
  sheet: string | undefined;
  groups: Group[];
  /** The kinds drawn, one component's after another's. */
  kinds: Drawn[];
  /** Each kind's use, as markup. */
  markup: string[];
}

/** A component nothing uses is drawn with no content but the design's own. */
function unused(design: Design, name: string): Kind {
  const screen = screenUnder(design);
  const use = parseMarkup(`<ui-${name}></ui-${name}>`).firstElementChild as Element;
  const at = { screen: screen.id, chain: [], list: null, times: 1, address: null, props: new Map(), depth: 0 };
  const sample = { screen: screen.id, address: null, use, at: { ...at, given: new Map() }, props: [], chain: [] };
  return { variant: '', uses: 0, on: new Map(), samples: [sample] };
}

/** What one state opens, as the page names it, when that is in the kind drawn. */
function openedAt(open: string, { address }: Sample, own: ReadonlySet<string | null>, k: number): string | undefined {
  if (address !== null && (open === address || open.startsWith(`${address}/`)))
    return `bdk${k}${open.slice(address.length)}`;
  return own.has(open) ? `bdk${k}/${open}` : undefined;
}

const roots = new WeakMap<Design['components'], Map<string, Element | null>>();

/** A component's template element, parsed once for a version. */
function rootOf(design: Design, name: string): Element | null {
  const mine = roots.get(design.components) ?? new Map<string, Element | null>();
  roots.set(design.components, mine);
  let root = mine.get(name);
  if (root === undefined) mine.set(name, (root = templateRoot(design, name)));
  return root;
}

/** The ids a component's file has, in its template and beside it. */
const idsOf = (design: Design, name: string): string[] =>
  [...(rootOf(design, name)?.parentNode?.querySelectorAll('[data-id]') ?? [])].map(
    (el) => el.getAttribute('data-id') ?? '',
  );

/** A sample has no state to say what it opens: its first dialog or popover is shown open. */
function openedInSample(design: Design, name: string): string | null {
  const root = rootOf(design, name);
  const over = root?.parentNode?.querySelector('dialog[data-id], [popover][data-id]');
  return over ? `bdk0/${over.getAttribute('data-id')}` : null;
}

/** The element a state opens, so that a menu or a dialog is seen: by the address of the use drawn,
    or by the component's own id. */
function opened(design: Design, name: string, kinds: Drawn[]): string | null {
  if (Object.hasOwn(design.samples, name)) return openedInSample(design, name);
  const own = new Set(idsOf(design, name));
  const found = kinds.flatMap(({ sample }, k) =>
    (design.screens.find((s) => s.id === sample.screen)?.states ?? []).flatMap(
      ({ open }) => (open === null ? undefined : openedAt(open, sample, own, k)) ?? [],
    ),
  );
  return found[0] ?? null;
}

export interface Member {
  name: string;
  uses: ComponentUses;
}

/** A sample's content is named by its keys alone in what is said of it. */
const inSampleWords = (reason: string) =>
  reason.replace(SAMPLE_KEYS, '').replace('not in content.schema.json', 'not in the sample');

/** The kinds of a component to try: its sample's, else what the screens use of it. */
function kindsOf(design: Design, { name, uses }: Member): Kind[] {
  const sampled = sampleKinds(design, name);
  if (sampled) return sampled;
  return uses.kinds.length > 0 ? uses.kinds : [unused(design, name)];
}

/** Each component's first kinds that draw, the most used first, and what its use reads. */
function drawable(design: Design, trial: LoadPayload, members: Member[], most: number) {
  const kinds: Drawn[] = [];
  const drawn: Resolved[] = [];
  const groups = members.map((member): Group => {
    const { name } = member;
    const all = kindsOf(design, member);
    const from = kinds.length;
    let broken = 0;
    let reason: string | null = null;
    for (const kind of all) {
      if (kinds.length - from === most) break;
      const first = firstDrawable(trial, name, kind.samples, kinds.length);
      if ('reason' in first) {
        broken += 1;
        reason ??= inSampleWords(first.reason);
      } else {
        kinds.push({ ...kind, component: name, sample: first.sample });
        drawn.push(first.drawn);
      }
    }
    const count = kinds.length - from;
    return { name, several: all.length > 1, more: all.length - count - broken, broken, reason, from, count };
  });
  return { kinds, drawn, groups };
}

/** What the page reads: the design's content and schema, with what each kind's use alone reads. */
function read(design: Design, base: Record<string, unknown>, drawn: Resolved[]) {
  return {
    fixture: Object.assign({ ...base }, ...drawn.map((d) => d.content)) as Record<string, unknown>,
    schema: withSchema(design.schema, Object.assign({}, ...drawn.map((d) => d.schema))),
  };
}

export function stageOf(
  design: Design,
  members: Member[],
  base: Record<string, unknown>,
  { sheet, most = MOST_KINDS }: { sheet?: string | undefined; most?: number } = {},
): Staged {
  const sampled = sampleContent(
    design,
    members.map((m) => m.name),
  );
  const content = { ...base, ...sampled.fixture };
  const reading = { ...design, schema: withSchema(design.schema, sampled.schema) };
  const trial = trialOf(reading, content);
  const { kinds, drawn, groups } = drawable(design, trial, members, most);
  const { fixture, schema } = read(reading, content, drawn);
  const from = screenUnder(design, kinds[0]?.sample.screen);
  const made = { sheet, groups, kinds, markup: drawn.map((d) => d.markup), fixture };
  const name = members[0]?.name ?? '';
  // A sheet opens nothing, which would cover its neighbours.
  const open = sheet === undefined ? opened(design, name, kinds) : null;
  // Laid out for whatever width it is drawn at; the stage lays it out anew for its own.
  const board = boardOf(made, { room: 1 });
  const fails = open !== null && whyNot({ ...trial, fixture, schema, open }, board) !== null;
  const state = { id: defaultState(from).id, open: fails ? null : open };
  return {
    design: withBoard({ ...design, schema }, board),
    screen: { id: PAGE, title: sheet ?? name, profiles: from.profiles, states: [state] },
    state,
    ...made,
  };
}

/** The name under a kind; nothing where its component has only one. */
export function labelOf({ kinds, groups }: Pick<Staged, 'kinds' | 'groups'>, k: number): string {
  const kind = kinds[k];
  if (!kind || !groups.some((g) => g.name === kind.component && g.several)) return '';
  return variantSaid(kind.variant) || 'Plain';
}

export interface Layout {
  /** The width the kinds wrap at, and the widest one of them may be, in the page's pixels. */
  wrap?: number;
  widest?: number;
  /** The page's pixels to one that is seen, where Fit draws it below 1:1: names keep their size at
      Fit. A zoom does not change it, so the drawings keep their rows and places. */
  room: number;
  /** Without the names under the kinds: the checks read the component alone. */
  bare?: boolean;
  /** What each heading of a sheet says after the name. */
  notes?: string[] | undefined;
}

type Boarded = Pick<Staged, 'kinds' | 'markup' | 'groups' | 'sheet'>;

const ESCAPED: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escaped = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPED[c] ?? c);

/** A name on the page, in the page's own ink: `size` and `line` as they are seen. */
const type = (size: number, line: number, room: number) =>
  `font:${size * room}px/${line * room}px system-ui,sans-serif;letter-spacing:normal;text-transform:none;` +
  `white-space:nowrap`;

/** A kind's cell: the drawing, and its name under it where there is more than one. */
function cell(staged: Boarded, k: number, { widest, room, bare }: Layout): string {
  const label = bare ? '' : labelOf(staged, k);
  // A sheet's cell holds what its component would put over the page (frame/shown.ts).
  const alone = staged.sheet === undefined;
  const [mark, holds] = alone ? ['', ''] : [' data-bd-cell', 'contain:layout;'];
  const least = alone ? NARROWEST : NARROWEST_ON_SHEET;
  const style =
    `position:relative;display:flex;flex-direction:column;align-items:center;flex:none;${holds}` +
    `min-width:${least}px;max-width:${widest ? `${Math.max(least, widest)}px` : '100%'}`;
  const name = label
    ? `<div style="margin-top:${10 * room}px;opacity:0.7;${type(12, 16, room)}">${escaped(label)}</div>`
    : '';
  return `<div data-id="bdw${k}" data-bd-held${mark} style="${style}">${staged.markup[k] ?? ''}${name}</div>`;
}

const cellsOf = (staged: Boarded, { from, count }: Group, layout: Layout): string =>
  Array.from({ length: count }, (_, i) => cell(staged, from + i, layout)).join('');

/** One component of a sheet: its name over a thin rule, and its kinds in rows under them. The page
    says the name for a reader in `SheetHeads.tsx`. */
function section(staged: Boarded, group: Group, n: number, layout: Layout): string {
  const { room, notes, wrap } = layout;
  // Neither the least width nor a long name makes a section wider than the page wraps at.
  const most = wrap ? wrap - 2 * EDGE : Infinity;
  const width = `min-width:${Math.min(COLUMN * room, most)}px` + (wrap ? `;max-width:${most}px` : '');
  const head =
    `box-sizing:border-box;${width};overflow:hidden;text-overflow:ellipsis;` +
    `margin-bottom:${16 * room}px;padding-bottom:${6 * room}px;` +
    `border-bottom:${room}px solid color-mix(in srgb,currentColor 18%,transparent);` +
    `${type(13, 18, room)};font-weight:600`;
  const rows = `display:flex;flex-wrap:wrap;align-items:flex-start;gap:${GAP}px`;
  const style =
    'position:relative;display:flex;flex-direction:column;align-items:stretch;' +
    'width:max-content;max-width:100%;min-width:min-content';
  return (
    `<div data-id="bdg${n}" style="${style}">` +
    `<div aria-hidden="true" style="${head}">${escaped(titleOf(group.name) + (notes?.[n] ?? ''))}</div>` +
    `<div style="${rows}">${cellsOf(staged, group, layout)}</div></div>`
  );
}

/** The page that draws the kinds, wrapping to rows: a component alone in the middle of the frame, a
    sheet's side by side from its top left, where the stage starts it. */
export function boardOf(staged: Boarded, layout: Layout): string {
  const { wrap } = layout;
  const page =
    `box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:flex-start;min-height:100vh;` +
    `width:${wrap ? `${wrap}px` : '100%'};padding:${EDGE}px`;
  const [only] = staged.groups;
  if (staged.sheet === undefined) {
    const middle = `margin:0 auto;align-content:safe center;justify-content:safe center;gap:${GAP}px`;
    return `<div style="${page};${middle}">${only ? cellsOf(staged, only, layout) : ''}</div>`;
  }
  const sections = staged.groups.map((group, n) => section(staged, group, n, layout));
  return `<div style="${page};margin:0;align-content:flex-start;gap:${BETWEEN}">${sections.join('')}</div>`;
}

export const withBoard = (design: Design, html: string): Design => ({
  ...design,
  html: { ...design.html, [PAGE]: html },
});

/** Elements of the component inside each kind: a menu or a popover can reach past its cell. */
export function partsOf({ design, kinds }: Staged): Anchor[] {
  const each = Math.max(1, Math.min(MOST_PARTS, Math.floor(MOST_ASKED / Math.max(1, kinds.length))));
  return kinds.flatMap(({ component }, k) =>
    idsOf(design, component)
      .slice(0, each)
      .map((id) => onPage(k, id)),
  );
}

/** An element of the component's file as kind `k` draws it on the page. */
export const onPage = (k: number, id: string): Anchor => ({ file: BOARD_FILE, id: `bdk${k}/${id}` });

/** A kind's own cell, which its label stands under. */
export const cellOf = (k: number): Anchor => ({ file: BOARD_FILE, id: `bdw${k}` });

/** A kind's own outermost element. */
export const rootOfKind = (k: number): Anchor => ({ file: BOARD_FILE, id: `bdk${k}` });

/** A component's part of a sheet, which its heading stands over. */
export const sectionOf = (n: number): Anchor => ({ file: BOARD_FILE, id: `bdg${n}` });

/** The kind a cell or a use of the page stands for, and the element within it. */
function drawnIn(kinds: Drawn[], id: string) {
  const [use = '', own] = id.split('/');
  const found = /^bd[kw](\d+)$/.exec(use);
  const name = found && kinds[Number(found[1])]?.component;
  return found && name ? { kind: Number(found[1]), name, own } : undefined;
}

/** Which kind an element of the page is in, and which element of its component's file it is;
    undefined for the page itself. */
export function inFile({ design, kinds }: Staged, anchor: Anchor): { kind: number; anchor: Anchor } | undefined {
  const found = drawnIn(kinds, anchor.id);
  const root = found && rootOf(design, found.name)?.getAttribute('data-id');
  if (!found || !root) return undefined;
  const file = `components/${found.name}.html`;
  const id = found.own !== undefined && elementIn(design, { file, id: found.own }) ? found.own : root;
  return { kind: found.kind, anchor: { file, id } };
}

export function hitInFile(staged: Staged, hit: Hit): { kind: number; hit: Hit } | undefined {
  const found = inFile(staged, hit);
  return found && { kind: found.kind, hit: { ...hit, ...found.anchor } };
}
