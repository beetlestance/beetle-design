import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { nextCell } from '../matrix/gridKeys.js';
import { useWindow } from '../matrix/useWindow.js';
import { indicesOf, offsetsOf, rangeOf, scrollToShow } from '../matrix/windowing.js';

/** One row's height; rows are one line, so positions are fixed. */
export const ROW_HEIGHT = 40;
/** A row whose detail runs to two lines, such as a finding's message or a known issue's note. */
export const TALL_ROW_HEIGHT = 56;
/** Details longer than this may not fit one line beside the case in a 620px column. */
const ONE_LINE = 64;

/** Whether a list's details need two-line rows. */
export const needsTall = (details: string[]) => details.some((d) => d.length > ONE_LINE);
/** Rows shown before the list scrolls inside its block. */
const MAX_ROWS = 12;
const OVERSCAN = 4;

export interface ListRow {
  key: string;
  /** The link's query (Review, with the case and shot), or none when there is nothing to open. */
  search?: string | undefined;
  /** The accessible name: the row's text in one sentence. */
  label: string;
  content: ReactNode;
}

/** A long list that renders only the rows in view plus the focused one, in a scroll box of at
    most 12 rows. One row is the tab stop (roving tabindex): arrows, Home, End, Page Up and
    Page Down move it, Enter opens it. Each row is a link, so it can be copied or opened anew. */
export function WindowedList({ label, rows, tall = false }: { label: string; rows: ListRow[]; tall?: boolean }) {
  const height = tall ? TALL_ROW_HEIGHT : ROW_HEIGHT;
  const offsets = useMemo(() => offsetsOf(rows.map(() => height)), [rows, height]);
  const box = Math.min(rows.length, MAX_ROWS) * height;
  const { ref, view, latest, scrollTo } = useWindow<HTMLDivElement>();
  const [active, setActive] = useState(0);
  const wantFocus = useRef(false);
  const current = Math.min(active, rows.length - 1);

  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    ref.current?.querySelector<HTMLElement>(`[data-row="${current}"]`)?.focus({ preventScroll: true });
  }, [current, ref]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const page = MAX_ROWS - 1;
    const next = nextCell(event.key, true, { row: current, col: 0 }, { rows: rows.length, cols: 1, page });
    if (!next || next.row === current) return;
    event.preventDefault();
    const top = scrollToShow(offsets, next.row, latest.current.top, box);
    if (top !== latest.current.top) scrollTo(top, 0);
    wantFocus.current = true;
    setActive(next.row);
  };

  const range = rangeOf(offsets, view.top, Math.min(view.height, box), OVERSCAN);
  return (
    <div ref={ref} className={tall ? 'ls-scroll is-tall' : 'ls-scroll'} style={{ height: box }}>
      <ul aria-label={label} className="ls-list" style={{ height: rows.length * height }}>
        {indicesOf(range, current).map((i) => {
          const row = rows[i];
          if (!row) return null;
          const common = {
            'data-row': i,
            className: 'ls-row',
            tabIndex: i === current ? 0 : -1,
            'aria-label': row.label,
            onFocus: () => setActive(i),
            onKeyDown,
          };
          return (
            <li key={row.key} aria-setsize={rows.length} aria-posinset={i + 1} style={{ top: i * height, height }}>
              {row.search ? (
                <Link to={{ search: row.search }} {...common}>
                  {row.content}
                </Link>
              ) : (
                <span {...common}>{row.content}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
