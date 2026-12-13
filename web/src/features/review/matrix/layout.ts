import type { Case, Labelled, ReviewModel, Shot, Viewport } from '../model.js';
import { variantsOf } from '../selection.js';
import type { Scale } from '../useViewPrefs.js';

/** Matrix layout (viewer plan, Matrix): cases down, grouped by section, one row per variant;
    skin × viewport across. Every size is fixed, so the grid can be windowed by arithmetic. */

/** Thumbnail height per scale; a column's width is that height times its viewport's shape. */
export const TILE_HEIGHT: Record<Scale, number> = { small: 96, medium: 150, large: 240 };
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
}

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

function columnsOf(model: ReviewModel, cases: Case[]): Column[] {
  const shots = cases.flatMap((c) => model.shotsOf(c.id));
  const expected = new Set(cases.flatMap((c) => c.expectedViewports));
  const viewports = model.viewports
    .map((viewport) => ({ viewport, own: shots.filter((s) => s.viewport === viewport.id) }))
    .filter(({ viewport, own }) => own.length > 0 || expected.has(viewport.id));
  return model.skins.flatMap((skin) =>
    viewports.map(({ viewport, own }) => ({ skin, viewport, aspect: aspectOf(viewport, own) })),
  );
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

export function buildLayout(model: ReviewModel): MatrixLayout {
  const cases = model.cases;
  const rows = rowsOf(model, cases);
  const shots = new Map<string, Shot>();
  for (const c of cases) for (const s of model.shotsOf(c.id)) shots.set(key(c.id, s.variant, s.skin, s.viewport), s);
  return {
    columns: columnsOf(model, cases),
    rows,
    caseRows: rows.flatMap((r, i) => (r.kind === 'case' ? [i] : [])),
    shotAt: (row, col) => shots.get(key(row.item.id, row.variant, col.skin.id, col.viewport.id)),
    missingAt: (row, col) =>
      row.firstVariant &&
      model.problemsOf(row.item.id).missing.some((m) => m.skin === col.skin.id && m.viewport === col.viewport.id),
  };
}

/** Pixel sizes for one scale: row heights (with the gap below) and column widths. */
export function sizesOf(layout: MatrixLayout, scale: Scale) {
  const tile = TILE_HEIGHT[scale];
  return {
    tile,
    rows: layout.rows.map((r) => (r.kind === 'section' ? SECTION_HEIGHT : tile + ROW_GAP)),
    cols: layout.columns.map((c) => Math.round(tile * c.aspect)),
  };
}
