/* A component alone on a page: each of its kinds drawn from one real use, side by side, and the way
   between an element of that page and the element of the component's file. */
import type { Anchor, Hit, LoadPayload } from '../../../frame/protocol.js';
import { parseMarkup } from './markup.js';
import { firstDrawable, trialOf, whyNot, withSchema, type Resolved } from './componentResolve.js';
import { templateRoot, variantSaid, type ComponentUses, type Kind, type Sample } from './componentUses.js';
import { elementIn } from './elements.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { defaultState } from './usePlay.js';

/** The page's own name; no screen of a design can take it. */
const PAGE = 'bd component';
const PAGE_FILE = `screens/${PAGE}.html`;

/** Kinds drawn at once; the rest are only counted. */
export const MOST_KINDS = 12;

/** Room under each kind for its label, in the page's pixels. */
export const LABEL_ROOM = 56;

/** Space around the kinds, and between them. */
export const EDGE = 32;
const GAP = 24;

/** The narrowest a kind's cell is, and a label's width by its letters, with clear space. */
const NARROWEST = 120;
const LETTER = 7.5;
const AROUND = 32;

/** Parts of each kind asked for, to see how far its drawing reaches. */
const MOST_PARTS = 40;

/** A kind and the use it is drawn from. */
export type Drawn = Kind & { sample: Sample };

export interface Staged {
  /** The design with the page added. */
  design: Design;
  screen: ScreenDef;
  state: StateDef;
  fixture: Record<string, unknown>;
  /** The kinds drawn, how many more there are, how many cannot be drawn and why the first of those
      cannot. */
  kinds: Drawn[];
  more: number;
  broken: number;
  reason: string | null;
  /** The component has more than one kind, so each says which it is. */
  several: boolean;
  /** Each kind's use, as markup. */
  markup: string[];
}

/** A component nothing uses is drawn with no content but the design's own. */
function unused(design: Design, name: string): Kind {
  const screen = design.screens.find((s) => s.id === design.file.entry) ?? (design.screens[0] as ScreenDef);
  const use = parseMarkup(`<bd-use></bd-use>`).firstElementChild as Element;
  use.setAttribute('name', name);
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

/** The element a state opens, so that a menu or a dialog is seen: by the address of the use drawn,
    or by the component's own id. */
function opened(design: Design, name: string, kinds: Drawn[]): string | null {
  const template = templateRoot(design, name)?.parentNode?.querySelectorAll('[data-id]') ?? [];
  const own = new Set([...template].map((el) => el.getAttribute('data-id')));
  const found = kinds.flatMap(({ sample }, k) =>
    (design.screens.find((s) => s.id === sample.screen)?.states ?? []).flatMap(
      ({ open }) => (open === null ? undefined : openedAt(open, sample, own, k)) ?? [],
    ),
  );
  return found[0] ?? null;
}

/** The first `most` kinds that draw, the most used first. */
function drawable(trial: LoadPayload, name: string, all: Kind[], most: number) {
  const found: { kind: Drawn; drawn: Resolved }[] = [];
  let broken = 0;
  let reason: string | null = null;
  for (const kind of all) {
    if (found.length === most) break;
    const first = firstDrawable(trial, name, kind.samples, found.length);
    if ('reason' in first) {
      broken += 1;
      reason ??= first.reason;
    } else found.push({ kind: { ...kind, sample: first.sample }, drawn: first.drawn });
  }
  return { found, broken, reason };
}

export function stageOf(
  design: Design,
  name: string,
  uses: ComponentUses,
  base: Record<string, unknown>,
  most = MOST_KINDS,
): Staged {
  const all = uses.kinds.length > 0 ? uses.kinds : [unused(design, name)];
  const trial = trialOf(design, base);
  const { found, broken, reason } = drawable(trial, name, all, most);
  const kinds = found.map((f) => f.kind);
  const markup = found.map((f) => f.drawn.markup);
  const fixture = Object.assign({ ...base }, ...found.map((f) => f.drawn.content)) as Record<string, unknown>;
  const schema = withSchema(design.schema, Object.assign({}, ...found.map((f) => f.drawn.schema)));
  const first = kinds[0]?.sample.screen;
  const from = design.screens.find((s) => s.id === first) ?? (design.screens[0] as ScreenDef);
  // Laid out for whatever width it is drawn at; the stage lays it out anew for its own.
  const several = all.length > 1;
  const board = boardOf({ kinds, markup, several }, { room: 1 });
  const open = opened(design, name, kinds);
  const fails = open !== null && whyNot({ ...trial, fixture, schema, open }, board) !== null;
  const state = { id: defaultState(from).id, open: fails ? null : open };
  return {
    design: withBoard({ ...design, schema }, board),
    screen: { id: PAGE, title: name, profiles: from.profiles, states: [state] },
    state,
    fixture,
    kinds,
    more: all.length - kinds.length - broken,
    broken,
    reason,
    several,
    markup,
  };
}

/** The name under a kind; nothing where there is only one. */
export function labelOf({ kinds, several }: Pick<Staged, 'kinds' | 'several'>, k: number): string {
  return several ? variantSaid(kinds[k]?.variant ?? '') || 'Plain' : '';
}

export interface Layout {
  /** The width the kinds wrap at, and the widest one of them may be, in the page's pixels. */
  wrap?: number;
  widest?: number;
  /** How much larger the room for a label is, where the page is drawn below 1:1. */
  room: number;
}

/** The page that draws the kinds: each in a cell at least as wide as its label, wrapping to rows,
    in the middle of the frame. One kind has no label and no room under it. */
export function boardOf(staged: Pick<Staged, 'kinds' | 'markup' | 'several'>, { wrap, widest, room }: Layout): string {
  const under = staged.several ? Math.ceil(LABEL_ROOM * room) : 0;
  const cells = staged.markup.map((use, k) => {
    const label = labelOf(staged, k);
    const least = Math.ceil(Math.max(NARROWEST, label.length * LETTER + AROUND) * (label ? room : 1));
    const style =
      `position:relative;display:flex;flex-direction:column;align-items:center;flex:none;` +
      `min-width:${least}px;max-width:${widest ? `${Math.max(least, widest)}px` : '100%'};padding-bottom:${under}px`;
    return `<div data-id="bdw${k}" style="${style}">${use}</div>`;
  });
  const board =
    `box-sizing:border-box;display:flex;flex-wrap:wrap;width:${wrap ? `${wrap}px` : '100%'};min-height:100vh;margin:0 auto;` +
    `align-content:safe center;justify-content:safe center;align-items:flex-start;gap:${GAP}px;padding:${EDGE}px`;
  return `<div style="${board}">${cells.join('')}</div>`;
}

export const withBoard = (design: Design, html: string): Design => ({
  ...design,
  html: { ...design.html, [PAGE]: html },
});

/** Elements of the component inside each kind: a menu or a popover can reach past its cell. */
export function partsOf({ design, kinds }: Staged, name: string): Anchor[] {
  const found = templateRoot(design, name)?.parentNode?.querySelectorAll('[data-id]') ?? [];
  const ids = [...found].slice(0, MOST_PARTS).map((el) => el.getAttribute('data-id') ?? '');
  return kinds.flatMap((_, k) => ids.map((id) => onPage(k, id)));
}

/** An element of the component's file as kind `k` draws it on the page. */
export const onPage = (k: number, id: string): Anchor => ({ file: PAGE_FILE, id: `bdk${k}/${id}` });

/** A kind's own cell, which its label stands under. */
export const cellOf = (k: number): Anchor => ({ file: PAGE_FILE, id: `bdw${k}` });

/** Which kind an element of the page is in, and which element of the component's file it is;
    undefined for the page itself. */
export function inFile(design: Design, name: string, anchor: Anchor): { kind: number; anchor: Anchor } | undefined {
  const [use = '', own] = anchor.id.split('/');
  const found = /^bd[kw](\d+)$/.exec(use);
  const root = templateRoot(design, name)?.getAttribute('data-id');
  if (!found || !root) return undefined;
  const file = `components/${name}.html`;
  const id = own !== undefined && elementIn(design, { file, id: own }) ? own : root;
  return { kind: Number(found[1]), anchor: { file, id } };
}

export function hitInFile(design: Design, name: string, hit: Hit): { kind: number; hit: Hit } | undefined {
  const found = inFile(design, name, hit);
  return found && { kind: found.kind, hit: { ...found.anchor, fx: hit.fx, fy: hit.fy } };
}
