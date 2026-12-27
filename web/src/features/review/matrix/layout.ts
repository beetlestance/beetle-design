import { WIDE_FROM } from '../../../components/arrangement.js';
import type { ChangeEntry } from '../compare/matching.js';
import type { Case, Labelled, Missing, ReviewModel, Shot, Viewport } from '../model.js';
import { variantsOf } from '../selection.js';
import type { Cell } from './gridKeys.js';

/** Matrix layout (viewer plan, Matrix): cases down, grouped by section, one row per variant;
    skin × viewport across. Every size is fixed, so the grid can be windowed by arithmetic. */

/** Gaps run only between rows, never between columns (decision 012). A section's line is 56 px,
    with 12 px above it and 8 px below. */
export const ROW_GAP = 12;
export const SECTION_HEIGHT = 76;
export const HEAD_HEIGHT = 56;
export const ROW_HEAD_WIDTH = 200;
/** At this width and under, the grid is stacked. */
export const STACKED = WIDE_FROM - 1;
/** Stacked: the gap below a case, one line of its name block and that block's padding, and one
    line of the column names (the count of cases has a line above them). */
const STACK_GAP = 12;
const CASE_LINE = 20;
const CASE_PAD = 8;
export const COLUMNS_LINE = 30;

/** The grid's fixed sizes. Wide: a column of case names at the left, every column across.
    Stacked: each case's name block stands above its pictures, and the skins take a line each,
    filling the width. */
export interface Metrics {
  headWidth: number;
  /** Wide, in a project with a design, at Fit: the width the columns share in proportion to their
      shapes, at a set height, as the design's do. */
  share?: number | undefined;
  /** Stacked only: the width one skin's columns fill, and the thumbnail height of Fit. */
  stack?: { width: number; fitHeight: number } | undefined;
}
export const WIDE_METRICS: Metrics = { headWidth: ROW_HEAD_WIDTH };
export const stackedMetrics = (width: number, fitHeight: number): Metrics => ({
  headWidth: 0,
  stack: { width, fitHeight },
});

export interface Column {
  skin: Labelled;
  viewport: Viewport;
  /** Width over height of this column's tiles. */
  aspect: number;
}

export type Row =
  | { kind: 'section'; section: string; count: number; note?: string }
  | { kind: 'case'; item: Case; variant: string; firstVariant: boolean; nav: number; removed?: boolean };

export type CaseRow = Extract<Row, { kind: 'case' }>;

export interface MatrixLayout {
  columns: Column[];
  rows: Row[];
  /** Row index of each case row, in order: the rows keyboard focus moves through. */
  caseRows: number[];
  shotAt: (row: CaseRow, col: Column) => Shot | undefined;
  /** The case list expected this skin and viewport and no shot was captured. */
  missingAt: (row: CaseRow, col: Column) => Missing | undefined;
  /** In a removed row: the capture only Before has in this column. */
  removedAt: (row: CaseRow, col: Column) => ChangeEntry | undefined;
  /** Viewports with shots for under 5 % of the cases shown, folded into "more viewports". */
  folded: Viewport[];
  /** Whether the folded viewports are shown, as columns after the others. */
  unfolded: boolean;
}

/** What the matrix shows: the filtered cases, the chosen skins and viewports (none chosen is
    all) and whether the folded viewports are open. */
export interface LayoutOptions {
  cases: Case[];
  skins: string[];
  viewports: string[];
  unfolded: boolean;
  /** In a project with a design: its sizes, which are columns here too, at its shapes, whether or
      not a screenshot has them. */
  beside?: readonly Beside[] | undefined;
  /** Captures only the Before revision has, by case, shown as outlined rows in a last section. */
  removed?: RemovedSection | undefined;
}

/** A design's size: under the implementation's id where it has one. */
export interface Beside {
  viewport: Viewport;
  aspect: number;
}

/** Removed captures (revision comparison): a section after every other, one row per case and variant. */
export interface RemovedSection {
  title: string;
  cases: { item: Case; entries: ChangeEntry[] }[];
}

/** A viewport folds when fewer than this share of the cases shown have or expect a shot there. */
export const FOLD_SHARE = 0.05;

const key = (...parts: string[]) => parts.join('\u0000');

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Tiles keep each viewport's shape (phones portrait, desktops landscape), from the shots'
    sizes, or the viewport's width when nothing was captured; tall pages are cropped from the top. */
function aspectOf(viewport: Viewport, shots: Shot[]): number {
  const shape = median(shots.map((s) => s.width / s.height)) ?? viewport.width / 900;
  return Math.max(0.5, Math.min(1.78, shape));
}

interface Present {
  viewport: Viewport;
  own: Shot[];
  /** Cases with a shot here or expecting one. */
  cases: number;
  /** The design's shape for it, where the design has the size. */
  shape?: number | undefined;
}

function presentViewports(model: ReviewModel, cases: Case[], beside: LayoutOptions['beside']): Present[] {
  const byViewport = new Map<string, { own: Shot[]; cases: Set<string> }>(
    model.viewports.map((v) => [v.id, { own: [], cases: new Set() }]),
  );
  for (const c of cases) {
    for (const vp of c.expectedViewports) byViewport.get(vp)?.cases.add(c.id);
    for (const s of model.shotsOf(c.id)) {
      const entry = byViewport.get(s.viewport);
      entry?.own.push(s);
      entry?.cases.add(c.id);
    }
  }
  const found = model.viewports.flatMap((viewport): Present[] => {
    const entry = byViewport.get(viewport.id);
    return entry && entry.cases.size > 0 ? [{ viewport, own: entry.own, cases: entry.cases.size }] : [];
  });
  return beside ? withBeside(found, beside) : found;
}

/** Every size of the design's in its place, never folded, then the screenshots' own; widest first,
    as on the design. */
function withBeside(found: Present[], beside: readonly Beside[]): Present[] {
  const theirs = beside.map(({ viewport, aspect }): Present => {
    const own = found.find((p) => p.viewport.id === viewport.id)?.own ?? [];
    return { viewport, own, cases: Infinity, shape: aspect };
  });
  const rest = found.filter((p) => !beside.some((b) => b.viewport.id === p.viewport.id));
  return [...theirs, ...rest].sort((a, b) => b.viewport.width - a.viewport.width);
}

/** The viewports to show and those folded, among the viewports turned on (none chosen is all).
    Nothing folds when every viewport shown is rare. */
function splitViewports(model: ReviewModel, opts: LayoutOptions) {
  const present = presentViewports(model, opts.cases, opts.beside).filter(
    (p) => opts.viewports.length === 0 || opts.viewports.includes(p.viewport.id),
  );
  const real = opts.cases.filter((c) => !model.absent?.has(c.id)).length;
  const isRare = (p: Present) => p.cases < real * FOLD_SHARE;
  const rare = present.filter(isRare);
  if (rare.length === present.length) return { main: present, rare: [] };
  return { main: present.filter((p) => !isRare(p)), rare };
}

function columnsOf(model: ReviewModel, opts: LayoutOptions) {
  const skins = opts.skins.length > 0 ? model.skins.filter((s) => opts.skins.includes(s.id)) : model.skins;
  const { main, rare } = splitViewports(model, opts);
  const across = (list: Present[]) =>
    skins.flatMap((skin) =>
      list.map(({ viewport, own, shape }) => ({ skin, viewport, aspect: shape ?? aspectOf(viewport, own) })),
    );
  const columns: Column[] = [...across(main), ...(opts.unfolded ? across(rare) : [])];
  return { columns, folded: rare.map((p) => p.viewport) };
}

function rowsOf(model: ReviewModel, cases: Case[]): Row[] {
  const sections = [...new Set(cases.map((c) => c.section))];
  const rows: Row[] = [];
  let nav = 0;
  for (const section of sections) {
    const inSection = cases.filter((c) => c.section === section);
    const count = inSection.filter((c) => !model.absent?.has(c.id)).length;
    rows.push({ kind: 'section', section, count, ...(count === 0 ? { note: 'no screenshot' } : {}) });
    for (const item of inSection) {
      const variants = variantsOf(model, item.id);
      (variants.length > 0 ? variants : ['']).forEach((variant, i) =>
        rows.push({ kind: 'case', item, variant, firstVariant: i === 0, nav: nav++ }),
      );
    }
  }
  return rows;
}

/** The removed section's rows, numbered on from `nav`. */
function removedRows(section: RemovedSection | undefined, nav: number): Row[] {
  if (!section || section.cases.length === 0) return [];
  const captures = section.cases.reduce((n, c) => n + c.entries.length, 0);
  const rows: Row[] = [
    {
      kind: 'section',
      section: section.title,
      count: section.cases.length,
      note: `· ${captures} capture${captures === 1 ? '' : 's'}`,
    },
  ];
  for (const { item, entries } of section.cases)
    [...new Set(entries.map((e) => e.variant))].forEach((variant, i) =>
      rows.push({ kind: 'case', item, variant, firstVariant: i === 0, nav: nav++, removed: true }),
    );
  return rows;
}

export function buildLayout(model: ReviewModel, opts: LayoutOptions): MatrixLayout {
  const cases = opts.cases;
  const shown = rowsOf(model, cases);
  const rows = [...shown, ...removedRows(opts.removed, shown.filter((r) => r.kind === 'case').length)];
  const removed = new Map<string, ChangeEntry>();
  for (const c of opts.removed?.cases ?? [])
    for (const e of c.entries) removed.set(key(e.case, e.variant, e.skin, e.viewport), e);
  const shots = new Map<string, Shot>();
  for (const c of cases) for (const s of model.shotsOf(c.id)) shots.set(key(c.id, s.variant, s.skin, s.viewport), s);
  const { columns, folded } = columnsOf(model, opts);
  return {
    columns,
    rows,
    caseRows: rows.flatMap((r, i) => (r.kind === 'case' ? [i] : [])),
    shotAt: (row, col) =>
      row.removed ? undefined : shots.get(key(row.item.id, row.variant, col.skin.id, col.viewport.id)),
    missingAt: (row, col) =>
      row.removed || !row.firstVariant
        ? undefined
        : model.problemsOf(row.item.id).missing.find((m) => m.skin === col.skin.id && m.viewport === col.viewport.id),
    removedAt: (row, col) =>
      row.removed ? removed.get(key(row.item.id, row.variant, col.skin.id, col.viewport.id)) : undefined,
    folded,
    unfolded: opts.unfolded && folded.length > 0,
  };
}

export interface Sizes {
  tile: number;
  /** The head's height. */
  head: number;
  /** Row heights, with the gap below. */
  rows: number[];
  /** Each column's width, its left edge and the line (skin) it is on. */
  cols: number[];
  lefts: number[];
  lanes: number[];
  laneCount: number;
  /** The widest line. */
  across: number;
  /** A case row's name block above its pictures; 0 when the names are at the left. */
  caseHeads: number[];
}

/** Each column's line and left edge: one line, or stacked, one per skin. */
function placeColumns(layout: MatrixLayout, stacked: boolean, widthOf: (column: Column) => number) {
  const skins = stacked ? [...new Set(layout.columns.map((c) => c.skin.id))] : [];
  const ends: number[] = skins.map(() => 0);
  const cols = layout.columns.map(widthOf);
  const lanes = layout.columns.map((c) => Math.max(0, skins.indexOf(c.skin.id)));
  const lefts = lanes.map((lane, i) => {
    const left = ends[lane] ?? 0;
    ends[lane] = left + (cols[i] ?? 0);
    return left;
  });
  return { cols, lanes, lefts, laneCount: Math.max(1, skins.length), across: Math.max(0, ...ends) };
}

/** The width of one unit of aspect: the thumbnail height, except stacked, where the widest skin
    fills the line at Fit and grows or shrinks with the scale from there. */
function unitOf(layout: MatrixLayout, tile: number, stack: Metrics['stack']): number {
  if (!stack) return tile;
  const bySkin = new Map<string, number>();
  for (const c of layout.columns) bySkin.set(c.skin.id, (bySkin.get(c.skin.id) ?? 0) + c.aspect);
  const widest = Math.max(0, ...bySkin.values());
  return widest > 0 ? ((stack.width / widest) * tile) / stack.fitHeight : tile;
}

/** A column's width: its shape at the thumbnail height, or its part of a shared width. */
function widthsOf(layout: MatrixLayout, tile: number, { stack, share }: Metrics) {
  const total = layout.columns.reduce((sum, c) => sum + c.aspect, 0);
  if (share !== undefined && total > 0) return (c: Column) => Math.floor((share * c.aspect) / total);
  const unit = unitOf(layout, tile, stack);
  const round = stack ? Math.floor : Math.round;
  return (c: Column) => round(unit * c.aspect);
}

/** Pixel sizes for one thumbnail height. `flagLines` says how many lines a case's marks take,
    for the stacked name block. */
export function sizesOf(
  layout: MatrixLayout,
  tile: number,
  metrics: Metrics,
  flagLines: (row: CaseRow) => number,
): Sizes {
  const stacked = metrics.stack !== undefined;
  const placed = placeColumns(layout, stacked, widthsOf(layout, tile, metrics));
  const caseHeads = layout.rows.map((r) =>
    stacked && r.kind === 'case' ? CASE_PAD + CASE_LINE * (1 + flagLines(r)) : 0,
  );
  const rows = layout.rows.map((r, i) => {
    if (r.kind === 'section') return SECTION_HEIGHT;
    return (caseHeads[i] ?? 0) + placed.laneCount * tile + (stacked ? STACK_GAP : ROW_GAP);
  });
  const head = stacked ? COLUMNS_LINE * (1 + placed.laneCount) : HEAD_HEIGHT;
  return { tile, head, rows, caseHeads, ...placed };
}

const clampTo = (n: number, length: number) => Math.max(0, Math.min(length - 1, n));

/** The focused cell after the layout changed (a filter, a fold): the same case and shot when
    still shown, otherwise the cell at the same place, clamped to the new grid. */
export function remapCell(from: MatrixLayout, to: MatrixLayout, at: Cell): Cell {
  const row = from.rows[from.caseRows[at.row] ?? -1];
  const col = from.columns[at.col];
  const nav =
    row?.kind === 'case'
      ? to.rows.find(
          (r) =>
            r.kind === 'case' && r.item.id === row.item.id && r.variant === row.variant && r.removed === row.removed,
        )
      : undefined;
  const index = col ? to.columns.findIndex((c) => c.skin.id === col.skin.id && c.viewport.id === col.viewport.id) : -1;
  return {
    row: nav?.kind === 'case' ? nav.nav : clampTo(at.row, to.caseRows.length),
    col: index >= 0 ? index : clampTo(at.col, to.columns.length),
  };
}
