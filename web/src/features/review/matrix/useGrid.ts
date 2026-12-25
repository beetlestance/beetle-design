import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { nextCell, type Cell } from './gridKeys.js';
import { remapCell, sizesOf, type CaseRow, type Metrics, type MatrixLayout } from './layout.js';
import { useWindow } from './useWindow.js';
import { indicesOf, offsetsOf, rangeOf, scrollToShow } from './windowing.js';

/** Extra rows and columns rendered beyond the edges, so a short scroll shows no blank band. */
const OVERSCAN_ROWS = 6;
const OVERSCAN_COLS = 2;

export const cellId = (at: Cell) => `${at.row}:${at.col}`;

/** The matrix's windowing and keyboard focus. `active` is a case row (an index into
    `layout.caseRows`) and a column; it holds the one tab stop (roving tabindex) and is always
    rendered, so focus never falls out of the DOM. When the layout changes (a filter, a fold),
    focus stays on the same shot if it is still shown, otherwise at the same place. */
export function useGrid(
  layout: MatrixLayout,
  tile: number,
  start: Cell,
  metrics: Metrics,
  flagLines: (row: CaseRow) => number,
) {
  const sizes = sizesOf(layout, tile, metrics, flagLines);
  const rowOffsets = offsetsOf(sizes.rows);
  const colOffsets = offsetsOf(sizes.cols);
  const { ref, view, latest, scrollTo } = useWindow<HTMLDivElement>();
  const [state, setState] = useState({ layout, active: start });
  let active = state.active;
  if (state.layout !== layout) {
    active = remapCell(state.layout, layout, state.active);
    setState({ layout, active });
  }
  const setActive = (at: Cell) => setState({ layout, active: at });
  const wantFocus = useRef(false);

  const show = (at: Cell) => {
    const v = latest.current;
    const row = layout.caseRows[at.row] ?? 0;
    const top = scrollToShow(rowOffsets, row, v.top, v.height - sizes.head);
    const x = sizes.lefts[at.col] ?? 0;
    const left = scrollToShow([x, x + (sizes.cols[at.col] ?? 0)], 0, v.left, v.width - metrics.headWidth);
    if (top !== v.top || left !== v.left) scrollTo(top, left);
  };
  const move = (at: Cell) => {
    show(at);
    wantFocus.current = true;
    setActive(at);
  };

  // Open on the cell the link names (the case just reviewed), scrolled into view; after a
  // filter, keep the focused cell in view.
  useLayoutEffect(() => show(active), [layout]);
  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    ref.current?.querySelector<HTMLElement>(`[data-cell="${cellId(active)}"]`)?.focus({ preventScroll: true });
  }, [active, ref]);

  /** Scrolls the row at `index` (a section heading) to the top and focuses the first case
      after it, in the same column. */
  const jump = (index: number) => {
    const nav = layout.caseRows.findIndex((r) => r > index);
    if (nav < 0) return;
    scrollTo(rowOffsets[index] ?? 0, latest.current.left);
    wantFocus.current = true;
    setActive({ row: nav, col: active.col });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const caseRow = sizes.rows[layout.caseRows[active.row] ?? 0] ?? sizes.tile;
    const page = Math.max(1, Math.floor((latest.current.height - sizes.head) / caseRow));
    const size = { rows: layout.caseRows.length, cols: layout.columns.length, page };
    const next = nextCell(event.key, event.ctrlKey || event.metaKey, active, size);
    if (!next) return;
    event.preventDefault();
    move(next);
  };

  const rowRange = rangeOf(rowOffsets, view.top, view.height - sizes.head, OVERSCAN_ROWS);
  const colRange = rangeOf(colOffsets, view.left, view.width - metrics.headWidth, OVERSCAN_COLS);
  return {
    ref,
    sizes,
    rowOffsets,
    colOffsets,
    rows: indicesOf(rowRange, layout.caseRows[active.row]),
    // Stacked columns are few and on several lines, so all of them are drawn.
    cols: metrics.stack ? layout.columns.map((_, i) => i) : indicesOf(colRange, active.col),
    active,
    /** A pointer picked a cell: it takes the tab stop without scrolling. */
    pick: setActive,
    jump,
    onKeyDown,
  };
}
