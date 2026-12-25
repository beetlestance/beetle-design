import { useCallback, useEffect, type RefObject } from 'react';
import type { Problems, ReviewModel } from '../model.js';
import type { Frame } from '../useViewPrefs.js';
import type { Cell } from './gridKeys.js';
import { COLUMNS_LINE, type CaseRow, type Column, type MatrixLayout, type Metrics, type Row } from './layout.js';
import { Magnifier } from './Magnifier.js';
import type { LoupeState, PointerAt } from './useLoupe.js';
import { MatrixCell } from './MatrixCell.js';
import { cellId, useGrid } from './useGrid.js';
import { changeMarks, type ChangesView } from './changes.js';

/** Room below the last row. */
const TAIL = 24;

export interface GridProps {
  model: ReviewModel;
  layout: MatrixLayout;
  /** Thumbnail height in pixels. */
  tile: number;
  /** The grid's fixed sizes: wide, or stacked with case names above their pictures. */
  metrics: Metrics;
  frame: Frame;
  surround: string;
  start: Cell;
  /** Opens Review on a cell's shot, or on a removed capture (its Before shot id). */
  onOpen: (row: CaseRow, col: Column, shotId: string | undefined, removed?: string) => void;
  /** Each case's review status (its status, fixed and open comments). */
  marksOf: Marks;
  loupe: { open: LoupeState | null; pointer: PointerAt | null };
  /** The grid's scroll box, for the magnifier's pointer tracking. */
  onGrid: (el: HTMLDivElement | null) => void;
  /** Set to a function that jumps to a section's heading, while the grid is shown. */
  jumpRef: RefObject<((section: string) => void) | null>;
  /** Changed since: the marks of what changed since Before. */
  changes?: ChangesView | undefined;
}

type Grid = ReturnType<typeof useGrid>;

/** The bundle's cases with a row, not counting the rows of captures only an earlier revision has. */
const casesShown = (model: ReviewModel, layout: MatrixLayout) =>
  new Set(
    layout.rows.flatMap((r) => (r.kind === 'case' && !r.removed && !model.absent?.has(r.item.id) ? [r.item.id] : [])),
  ).size;

/** A case's review status as short marks with their status tone. */
export type Marks = (caseId: string) => [tone: string, text: string][];

function Corner({ model, layout, metrics }: { model: ReviewModel; layout: MatrixLayout; metrics: Metrics }) {
  const shown = casesShown(model, layout);
  const total = model.cases.length;
  const absent = model.absent?.size ?? 0;
  const cases =
    shown === total
      ? `${total.toLocaleString()} cases`
      : `${shown.toLocaleString()} of ${total.toLocaleString()} cases`;
  return (
    <div role="columnheader" aria-colindex={1} className="mx-corner" style={{ width: metrics.headWidth || undefined }}>
      {cases}
      {absent > 0 && ` · ${absent.toLocaleString()} not implemented`}
    </div>
  );
}

function Head(props: { model: ReviewModel; layout: MatrixLayout; grid: Grid; metrics: Metrics }) {
  const { model, layout, grid, metrics } = props;
  const { sizes } = grid;
  const place = (c: number) => ({
    left: metrics.headWidth + (sizes.lefts[c] ?? 0),
    width: sizes.cols[c],
    ...(metrics.stack ? { top: COLUMNS_LINE * (1 + (sizes.lanes[c] ?? 0)), height: COLUMNS_LINE } : {}),
  });
  return (
    <div role="row" aria-rowindex={1} className="mx-head" style={{ height: sizes.head }}>
      <Corner model={model} layout={layout} metrics={metrics} />
      {grid.cols.map((c) => {
        const col = layout.columns[c];
        if (!col) return null;
        const name = `${col.skin.label} · ${col.viewport.label}`;
        return (
          <div key={c} role="columnheader" aria-colindex={c + 2} className="mx-colhead" title={name} style={place(c)}>
            {name}
          </div>
        );
      })}
    </div>
  );
}

/** Every problem of a case as a short mark in its status colour. */
function problemMarks(p: Problems): [string, string][] {
  const marks: [string, string | false][] = [
    ['is-fail', p.findings.length > 0 && `${p.findings.length} findings`],
    ['is-warn', p.changed.length > 0 && 'changed in this run'],
    ['is-warn', p.known && 'known issue'],
    ['is-warn', p.notCaptured !== undefined && `not captured: ${p.notCaptured}`],
    ['is-warn', p.unlisted && 'not in the case list'],
    ['is-warn', p.missing.length > 0 && `${p.missing.length} missing`],
  ];
  return marks.filter((m): m is [string, string] => m[1] !== false);
}

/** Every mark a case's name carries: what it is, what changed, its problems and its review. A
    removed row's marks are what changed and whether this revision still has the case. */
function rowMarks(model: ReviewModel, row: CaseRow, marksOf: Marks, changes: ChangesView | undefined) {
  const changed = changes ? changeMarks(changes, row.item.id, Boolean(row.removed)) : [];
  if (row.removed) {
    const still = changes?.inAfter(row.item.id);
    const said = still ? 'Still in this revision, without these captures' : 'Not in this revision';
    return [...changed, ['dim', said] as [string, string]];
  }
  const marks: [string, string][] = [
    ...(model.absent?.has(row.item.id) ? [['dim', 'not implemented'] as [string, string]] : []),
    ...changed,
    ...problemMarks(model.problemsOf(row.item.id)),
    ...marksOf(row.item.id),
  ];
  return row.firstVariant ? marks : [];
}

/** The lines a case's marks take across `width`, from about 7 px a character and the gaps. */
function linesOf(marks: [string, string][], width: number): number {
  const across = marks.reduce((sum, [, text]) => sum + text.length * 7 + 10, 0);
  return Math.ceil(across / Math.max(1, width - 16));
}

/** The case, its variant, every problem it has and its review status, as short marks in the
    status colours. */
function RowHead(props: {
  row: CaseRow;
  marks: [string, string][];
  width: number | undefined;
  height: number | undefined;
}) {
  const { row, marks, width, height } = props;
  return (
    <div
      role="rowheader"
      aria-colindex={1}
      className={`mx-rowhead${row.removed ? ' is-removed' : ''}`}
      style={{ width, height }}
    >
      <span className="mx-title">{row.item.title}</span>
      <span className="mx-id">
        {row.item.id}
        {row.variant && ` / ${row.variant}`}
      </span>
      {marks.length > 0 && (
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
  metrics: Metrics;
  index: number;
  onOpen: GridProps['onOpen'];
  marksOf: Marks;
  changes?: ChangesView | undefined;
}) {
  const { model, layout, grid, metrics, index, onOpen, marksOf, changes } = props;
  const row = layout.rows[index] as Row;
  const { sizes } = grid;
  const top = sizes.head + (grid.rowOffsets[index] ?? 0);
  if (row.kind === 'section')
    return (
      <div role="row" aria-rowindex={index + 2} className="mx-section" style={{ top }}>
        <div role="rowheader" aria-colindex={1} aria-colspan={layout.columns.length + 1}>
          {row.section} <span className="dim">{row.note ?? row.count}</span>
        </div>
      </div>
    );
  const nav = row.nav;
  const head = sizes.caseHeads[index] ?? 0;
  const stack = metrics.stack;
  return (
    <div
      role="row"
      aria-rowindex={index + 2}
      className="mx-row"
      style={{ top, height: head + sizes.laneCount * sizes.tile }}
    >
      <RowHead
        row={row}
        marks={rowMarks(model, row, marksOf, changes)}
        width={stack ? stack.width : metrics.headWidth}
        height={stack ? head : undefined}
      />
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
            left={metrics.headWidth + (sizes.lefts[c] ?? 0)}
            width={sizes.cols[c] ?? 0}
            top={stack ? head + (sizes.lanes[c] ?? 0) * sizes.tile : undefined}
            height={stack ? sizes.tile : undefined}
            tabbable={grid.active.row === nav && grid.active.col === c}
            changes={changes}
            onOpen={() => {
              grid.pick(at);
              onOpen(row, col, layout.shotAt(row, col)?.id, layout.removedAt(row, col)?.before?.shot);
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
  const { model, layout, tile, metrics, frame, surround, start, onOpen, marksOf, loupe, onGrid, jumpRef, changes } =
    props;
  const stack = metrics.stack;
  const flagLines = (row: CaseRow) => (stack ? linesOf(rowMarks(model, row, marksOf, changes), stack.width) : 0);
  const grid = useGrid(layout, tile, start, metrics, flagLines);
  const width = metrics.headWidth + grid.sizes.across;
  const height = grid.sizes.head + (grid.rowOffsets.at(-1) ?? 0) + TAIL;
  const gridRef = grid.ref;
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      gridRef.current = el;
      onGrid(el);
    },
    [gridRef, onGrid],
  );
  useEffect(() => {
    jumpRef.current = (section) => {
      const index = layout.rows.findIndex((r) => r.kind === 'section' && r.section === section);
      if (index >= 0) grid.jump(index);
    };
  });
  useEffect(
    () => () => {
      jumpRef.current = null;
    },
    [jumpRef],
  );
  return (
    <>
      <div
        ref={setRef}
        role="grid"
        tabIndex={-1}
        aria-label="Matrix: cases by skin and viewport"
        aria-rowcount={layout.rows.length + 1}
        aria-colcount={layout.columns.length + 1}
        className={`mx-grid surround-${surround} frame-${frame}${changes ? ' is-changes' : ''}${stack ? ' mx-stacked' : ''}`}
        onKeyDown={grid.onKeyDown}
      >
        <div className="mx-sizer" style={{ width, height }}>
          <Head model={model} layout={layout} grid={grid} metrics={metrics} />
          {grid.rows.map((index) => (
            <GridRow
              key={index}
              model={model}
              layout={layout}
              grid={grid}
              metrics={metrics}
              index={index}
              onOpen={onOpen}
              marksOf={marksOf}
              changes={changes}
            />
          ))}
        </div>
      </div>
      <Magnifier model={model} layout={layout} frame={frame} gridRef={grid.ref} active={grid.active} loupe={loupe} />
    </>
  );
}
