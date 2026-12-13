import type { Case, Labelled, ReviewModel, Shot, Viewport } from '../model.js';
import { variantsOf } from '../selection.js';
import type { Cell } from './gridKeys.js';

/** Matrix layout (viewer plan, Matrix): cases down, grouped by section, one row per variant;
    skin × viewport across. Every size is fixed, so the grid can be windowed by arithmetic. */

/** Gaps run only between rows, never between columns (decision 012). */
export const ROW_GAP = 16;
export const SECTION_HEIGHT = 40;
export const HEAD_HEIGHT = 40;
export const ROW_HEAD_WIDTH = 272;

export interface Column {
  skin: Labelled;
  viewport: Viewport;
  /** Width over height of this column's tiles. */
  aspect: number;
}

export type Row =
  | { kind: 'section'; section: string; count: number }
  | { kind: 'case'; item: Case; variant: string; firstVariant: boolean; nav: number };

export type CaseRow = Extract<Row, { kind: 'case' }>;

export interface MatrixLayout {
  columns: Column[];
  rows: Row[];
  /** Row index of each case row, in order: the rows keyboard focus moves through. */
  caseRows: number[];
  shotAt: (row: CaseRow, col: Column) => Shot | undefined;
  /** The case list expected this skin and viewport and no shot was captured. */
  missingAt: (row: CaseRow, col: Column) => boolean;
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
}

function presentViewports(model: ReviewModel, cases: Case[]): Present[] {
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
  return model.viewports.flatMap((viewport) => {
    const entry = byViewport.get(viewport.id);
    return entry && entry.cases.size > 0 ? [{ viewport, own: entry.own, cases: entry.cases.size }] : [];
  });
}

/** The viewports to show and those folded. Nothing folds when the reviewer chose viewports, or
    when every viewport is rare. */
function splitViewports(model: ReviewModel, opts: LayoutOptions) {
  const present = presentViewports(model, opts.cases);
  if (opts.viewports.length > 0)
    return { main: present.filter((p) => opts.viewports.includes(p.viewport.id)), rare: [] };
  const isRare = (p: Present) => p.cases < opts.cases.length * FOLD_SHARE;
  const rare = present.filter(isRare);
  if (rare.length === present.length) return { main: present, rare: [] };
  return { main: present.filter((p) => !isRare(p)), rare };
}

function columnsOf(model: ReviewModel, opts: LayoutOptions) {
  const skins = opts.skins.length > 0 ? model.skins.filter((s) => opts.skins.includes(s.id)) : model.skins;
  const { main, rare } = splitViewports(model, opts);
  const across = (list: Present[]) =>
    skins.flatMap((skin) => list.map(({ viewport, own }) => ({ skin, viewport, aspect: aspectOf(viewport, own) })));
  const columns: Column[] = [...across(main), ...(opts.unfolded ? across(rare) : [])];
  return { columns, folded: rare.map((p) => p.viewport) };
}

function rowsOf(model: ReviewModel, cases: Case[]): Row[] {
  const sections = [...new Set(cases.map((c) => c.section))];
  const rows: Row[] = [];
  let nav = 0;
  for (const section of sections) {
    const inSection = cases.filter((c) => c.section === section);
    rows.push({ kind: 'section', section, count: inSection.length });
    for (const item of inSection) {
      const variants = variantsOf(model, item.id);
      (variants.length > 0 ? variants : ['']).forEach((variant, i) =>
        rows.push({ kind: 'case', item, variant, firstVariant: i === 0, nav: nav++ }),
      );
    }
  }
  return rows;
}

export function buildLayout(model: ReviewModel, opts: LayoutOptions): MatrixLayout {
  const cases = opts.cases;
  const rows = rowsOf(model, cases);
  const shots = new Map<string, Shot>();
  for (const c of cases) for (const s of model.shotsOf(c.id)) shots.set(key(c.id, s.variant, s.skin, s.viewport), s);
  const { columns, folded } = columnsOf(model, opts);
  return {
    columns,
    rows,
    caseRows: rows.flatMap((r, i) => (r.kind === 'case' ? [i] : [])),
    shotAt: (row, col) => shots.get(key(row.item.id, row.variant, col.skin.id, col.viewport.id)),
    missingAt: (row, col) =>
      row.firstVariant &&
      model.problemsOf(row.item.id).missing.some((m) => m.skin === col.skin.id && m.viewport === col.viewport.id),
    folded,
    unfolded: opts.unfolded && folded.length > 0,
  };
}

/** Pixel sizes for one thumbnail height: row heights (with the gap below) and column widths. */
export function sizesOf(layout: MatrixLayout, tile: number) {
  return {
    tile,
    rows: layout.rows.map((r) => (r.kind === 'section' ? SECTION_HEIGHT : tile + ROW_GAP)),
    cols: layout.columns.map((c) => Math.round(tile * c.aspect)),
  };
}

const clampTo = (n: number, length: number) => Math.max(0, Math.min(length - 1, n));

/** The focused cell after the layout changed (a filter, a fold): the same case and shot when
    still shown, otherwise the cell at the same place, clamped to the new grid. */
export function remapCell(from: MatrixLayout, to: MatrixLayout, at: Cell): Cell {
  const row = from.rows[from.caseRows[at.row] ?? -1];
  const col = from.columns[at.col];
  const nav =
    row?.kind === 'case'
      ? to.rows.find((r) => r.kind === 'case' && r.item.id === row.item.id && r.variant === row.variant)
      : undefined;
  const index = col ? to.columns.findIndex((c) => c.skin.id === col.skin.id && c.viewport.id === col.viewport.id) : -1;
  return {
    row: nav?.kind === 'case' ? nav.nav : clampTo(at.row, to.caseRows.length),
    col: index >= 0 ? index : clampTo(at.col, to.columns.length),
  };
}
