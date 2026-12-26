/* A component alone on a page: each of its kinds drawn from one real use, side by side, and the way
   between an element of that page and the element of the component's file. */
import type { Anchor, Hit } from '../../../frame/protocol.js';
import { templateRoot, type ComponentUses, type Kind, type Sample } from './componentUses.js';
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

export interface Staged {
  /** The design with the page added. */
  design: Design;
  screen: ScreenDef;
  state: StateDef;
  fixture: Record<string, unknown>;
  /** The kinds drawn, and how many more there are. */
  kinds: Kind[];
  more: number;
}

const escaped = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** A component nothing uses is drawn with no content but the design's own. */
function unused(design: Design): Kind {
  const screen = design.screens.find((s) => s.id === design.file.entry) ?? (design.screens[0] as ScreenDef);
  const sample: Sample = { screen: screen.id, address: null, props: [], slots: '', data: [], row: null };
  return { variant: '', uses: 0, sample };
}

function useMarkup(name: string, { props, slots, data, row }: Sample, k: number): string {
  const attributes = [
    ['name', name],
    ['data-id', `bdk${k}`],
    ...(data.length > 0 ? [['data', data.join('.')]] : []),
    ...props,
  ];
  const use = `<bd-use ${attributes.map(([n = '', v = '']) => `${n}="${escaped(v)}"`).join(' ')}>${slots}</bd-use>`;
  // A list of one, so that what reads a row reads it as on its screen.
  return row ? `<div data-each="bdk${k}">${use}</div>` : use;
}

const BOARD =
  'position:fixed;inset:0;overflow:auto;box-sizing:border-box;display:flex;flex-wrap:wrap;' +
  'align-content:safe center;justify-content:safe center;align-items:flex-start;gap:24px;padding:32px';
const CELL = `position:relative;min-width:120px;max-width:100%;padding-bottom:${LABEL_ROOM}px`;

/** What one state opens, as the page names it, when that is in the kind drawn. */
function openedAt(open: string, { address }: Sample, own: ReadonlySet<string | null>, k: number): string | undefined {
  if (address !== null && (open === address || open.startsWith(`${address}/`)))
    return `bdk${k}${open.slice(address.length)}`;
  return own.has(open) ? `bdk${k}/${open}` : undefined;
}

/** The element a state opens, so that a menu or a dialog is seen: by the address of the use drawn,
    or by the component's own id. */
function opened(design: Design, name: string, kinds: Kind[]): string | null {
  const template = templateRoot(design, name)?.parentNode?.querySelectorAll('[data-id]') ?? [];
  const own = new Set([...template].map((el) => el.getAttribute('data-id')));
  const found = kinds.flatMap(({ sample }, k) =>
    (design.screens.find((s) => s.id === sample.screen)?.states ?? []).flatMap(
      ({ open }) => (open === null ? undefined : openedAt(open, sample, own, k)) ?? [],
    ),
  );
  return found[0] ?? null;
}

export function stageOf(
  design: Design,
  name: string,
  uses: ComponentUses,
  base: Record<string, unknown>,
  drawn = MOST_KINDS,
): Staged {
  const all = uses.kinds.length > 0 ? uses.kinds : [unused(design)];
  const kinds = all.slice(0, drawn);
  const cells = kinds.map(
    ({ sample }, k) => `<div data-id="bdw${k}" style="${CELL}">${useMarkup(name, sample, k)}</div>`,
  );
  const rows = Object.fromEntries(
    kinds.flatMap(({ sample }, k) => (sample.row ? [[`bdk${k}`, [sample.row.item]]] : [])),
  );
  const first = kinds[0]?.sample.screen;
  const from = design.screens.find((s) => s.id === first) ?? (design.screens[0] as ScreenDef);
  const state = { id: defaultState(from).id, open: opened(design, name, kinds) };
  return {
    design: { ...design, html: { ...design.html, [PAGE]: `<div style="${BOARD}">${cells.join('')}</div>` } },
    screen: { id: PAGE, title: name, profiles: from.profiles, states: [state] },
    state,
    fixture: { ...base, ...rows },
    kinds,
    more: all.length - kinds.length,
  };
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
