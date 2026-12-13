import { tip } from '../../../components/HoverLabel.js';
import type { Marks } from '../CaseQueue.js';
import type { ReviewModel } from '../model.js';
import type { Frame } from '../useViewPrefs.js';
import type { Cell } from './gridKeys.js';
import { HEAD_HEIGHT, ROW_HEAD_WIDTH, type CaseRow, type MatrixLayout, type Row } from './layout.js';
import { Magnifier } from './Magnifier.js';
import { MatrixCell } from './MatrixCell.js';
import { cellId, useGrid } from './useGrid.js';

/** Room below the last row, so the floating dock never covers it. */
const TAIL = 96;

interface GridProps {
  model: ReviewModel;
  layout: MatrixLayout;
  /** Thumbnail height in pixels. */
  tile: number;
  frame: Frame;
  surround: string;
  start: Cell;
  onOpen: (row: CaseRow, shotId: string | undefined) => void;
  /** Each case's review status (decision, fixed and open comments). */
  marksOf: Marks;
  onFold: () => void;
}

/** Width of the "more viewports" toggle after the last column. */
const FOLD_WIDTH = 168;

type Grid = ReturnType<typeof useGrid>;

const casesShown = (layout: MatrixLayout) => layout.rows.reduce((n, r) => n + (r.kind === 'section' ? r.count : 0), 0);

function Corner({ model, layout }: { model: ReviewModel; layout: MatrixLayout }) {
  const shown = casesShown(layout);
  const total = model.cases.length;
  return (
    <div role="columnheader" aria-colindex={1} className="mx-corner" style={{ width: ROW_HEAD_WIDTH }}>
      {shown === total
        ? `${total.toLocaleString()} cases`
        : `${shown.toLocaleString()} of ${total.toLocaleString()} cases`}
    </div>
  );
}

/** The toggle for viewports with shots for under 5 % of the cases shown. */
function FoldHead({ layout, left, onFold }: { layout: MatrixLayout; left: number; onFold: () => void }) {
  const n = layout.folded.length;
  const names = layout.folded.map((v) => v.label).join(', ');
  return (
    <div
      role="columnheader"
      aria-colindex={layout.columns.length + 2}
      className="mx-foldhead"
      style={{ left, width: FOLD_WIDTH }}
    >
      <button
        type="button"
        className="mx-fold"
        aria-expanded={layout.unfolded}
        {...tip(`More viewports: under 5% of the cases shown, ${names}`)}
        onClick={onFold}
      >
        {layout.unfolded ? `Fold ${n} viewport${n === 1 ? '' : 's'}` : `${n} more viewport${n === 1 ? '' : 's'}`}
      </button>
    </div>
  );
}

function Head({
  model,
  layout,
  grid,
  onFold,
}: {
  model: ReviewModel;
  layout: MatrixLayout;
  grid: Grid;
  onFold: () => void;
}) {
  return (
    <div role="row" aria-rowindex={1} className="mx-head" style={{ height: HEAD_HEIGHT }}>
      <Corner model={model} layout={layout} />
      {grid.cols.map((c) => {
        const col = layout.columns[c];
        if (!col) return null;
        const name = `${col.skin.label} · ${col.viewport.label}`;
        return (
          <div
            key={c}
            role="columnheader"
            aria-colindex={c + 2}
            className="mx-colhead"
            title={name}
            style={{ left: ROW_HEAD_WIDTH + (grid.colOffsets[c] ?? 0), width: grid.sizes.cols[c] }}
          >
            {name}
          </div>
        );
      })}
      {layout.folded.length > 0 && (
        <FoldHead layout={layout} left={ROW_HEAD_WIDTH + (grid.colOffsets.at(-1) ?? 0)} onFold={onFold} />
      )}
    </div>
  );
}

/** The case, its variant, every problem it has and its review status, as short marks in the
    status colours. */
function RowHead({ model, row, marksOf }: { model: ReviewModel; row: CaseRow; marksOf: Marks }) {
  const p = model.problemsOf(row.item.id);
  const marks: [string, string][] = [
    ...(p.findings.length ? [['is-fail', `${p.findings.length} findings`] as [string, string]] : []),
    ...(p.known ? [['is-warn', 'known issue'] as [string, string]] : []),
    ...(p.unlisted ? [['is-warn', 'not in the case list'] as [string, string]] : []),
    ...(p.missing.length ? [['is-warn', `${p.missing.length} missing`] as [string, string]] : []),
    ...marksOf(row.item.id),
  ];
  return (
    <div role="rowheader" aria-colindex={1} className="mx-rowhead" style={{ width: ROW_HEAD_WIDTH }}>
      <span className="mx-title">{row.item.title}</span>
      <span className="mx-id">
        {row.item.id}
        {row.variant && ` / ${row.variant}`}
      </span>
      {row.firstVariant && marks.length > 0 && (
        <span className="mx-flags">
          {marks.map(([tone, text]) => (
            <span key={text} className={tone}>
              {text}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

function GridRow(props: {
  model: ReviewModel;
  layout: MatrixLayout;
  grid: Grid;
  index: number;
  onOpen: GridProps['onOpen'];
  marksOf: Marks;
}) {
  const { model, layout, grid, index, onOpen, marksOf } = props;
  const row = layout.rows[index] as Row;
  const top = HEAD_HEIGHT + (grid.rowOffsets[index] ?? 0);
  if (row.kind === 'section')
    return (
      <div role="row" aria-rowindex={index + 2} className="mx-section" style={{ top }}>
        <div role="rowheader" aria-colindex={1} aria-colspan={layout.columns.length + 1}>
          {row.section} <span className="dim">{row.count}</span>
        </div>
      </div>
    );
  const nav = row.nav;
  return (
    <div role="row" aria-rowindex={index + 2} className="mx-row" style={{ top, height: grid.sizes.tile }}>
      <RowHead model={model} row={row} marksOf={marksOf} />
      {grid.cols.map((c) => {
        const col = layout.columns[c];
        if (!col) return null;
        const at = { row: nav, col: c };
        return (
          <MatrixCell
            key={c}
            model={model}
            layout={layout}
            row={row}
            col={col}
            colIndex={c}
            id={cellId(at)}
            left={ROW_HEAD_WIDTH + (grid.colOffsets[c] ?? 0)}
            width={grid.sizes.cols[c] ?? 0}
            tabbable={grid.active.row === nav && grid.active.col === c}
            onOpen={() => {
              grid.pick(at);
              onOpen(row, layout.shotAt(row, col)?.id);
            }}
          />
        );
      })}
    </div>
  );
}

/** The matrix as an ARIA grid. Only the rows and columns on screen are in the DOM, plus the
    focused cell; each row is one strip of touching tiles on the chosen surround. */
export function MatrixGrid(props: GridProps) {
  const { model, layout, tile, frame, surround, start, onOpen, marksOf, onFold } = props;
  const grid = useGrid(layout, tile, start);
  const fold = layout.folded.length > 0 ? FOLD_WIDTH : 0;
  const width = ROW_HEAD_WIDTH + (grid.colOffsets.at(-1) ?? 0) + fold;
  const height = HEAD_HEIGHT + (grid.rowOffsets.at(-1) ?? 0) + TAIL;
  return (
    <>
      <div
        ref={grid.ref}
        role="grid"
        tabIndex={-1}
        aria-label="Matrix: cases by skin and viewport"
        aria-rowcount={layout.rows.length + 1}
        aria-colcount={layout.columns.length + 1 + (fold ? 1 : 0)}
        className={`mx-grid surround-${surround} frame-${frame}`}
        onKeyDown={grid.onKeyDown}
      >
        <div className="mx-sizer" style={{ width, height }}>
          <Head model={model} layout={layout} grid={grid} onFold={onFold} />
          {grid.rows.map((index) => (
            <GridRow
              key={index}
              model={model}
              layout={layout}
              grid={grid}
              index={index}
              onOpen={onOpen}
              marksOf={marksOf}
            />
          ))}
        </div>
      </div>
      <Magnifier model={model} layout={layout} frame={frame} gridRef={grid.ref} active={grid.active} />
    </>
  );
}
