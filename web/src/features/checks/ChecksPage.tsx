/* Checks, on both sides: totals that filter, then one table, grouped by screen, a row per state and
   a column per theme and size. A cell opens what it found directly under its row, and closes on a
   second press or Escape. The open cell and the filter are in the link. */
import { Fragment, useRef, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { tip } from '../../components/HoverLabel.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { only, TONE, totalsOf, type Cell, type Column, type Group, type Kind, type Row } from './cells.js';

/** What a cell opens. */
export interface Found {
  /** Findings shown, said beside the title; none is said for a cell with nothing to count. */
  count?: number | undefined;
  /** Review at this place. */
  to?: string | undefined;
  body: ReactNode;
}

const CELL = 'cell';
const SHOW = 'show';
export const cellParam = (row: string, column: string) => `${row}~${column}`;

function useParam(name: string): [string | null, (value: string | undefined) => void] {
  const [params, setParams] = useSearchParams();
  const set = (value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  };
  return [params.get(name), set];
}

function Totals({ groups, show, onShow }: { groups: Group[]; show: Kind | undefined; onShow: (k?: Kind) => void }) {
  return (
    <div className="ck-totals" role="group" aria-label="Show">
      <button type="button" className="dz-chip" aria-pressed={show === undefined} onClick={() => onShow()}>
        All
      </button>
      {totalsOf(groups).map(({ kind, text }) => (
        <button
          key={kind}
          type="button"
          className={`dz-chip ${TONE[kind]}`}
          aria-pressed={show === kind}
          onClick={() => onShow(show === kind ? undefined : kind)}
        >
          <span className="ck-dot" aria-hidden="true" />
          {text}
        </button>
      ))}
    </div>
  );
}

interface TableProps {
  columns: Column[];
  group: Group;
  open: string | null;
  onOpen: (cell: string | undefined) => void;
  found: (row: string, column: string) => Found;
}

function CellButton(props: {
  cell: Cell;
  name: string;
  column: string;
  open: boolean;
  id: string;
  onPress: () => void;
}) {
  const { cell, name, column, open, id, onPress } = props;
  return (
    <button
      type="button"
      className={`ck-cell ${TONE[cell.kind]}`}
      data-cell={id}
      aria-expanded={open}
      onClick={onPress}
    >
      <span className="sr-only">{`${name}, `}</span>
      <span className="ck-col">{column}</span>
      <span className="ck-dot" aria-hidden="true" />
      <span className="sr-only">: </span>
      <span className="ck-word">{cell.word}</span>
    </button>
  );
}

function Under(props: { title: string; found: Found; span: number; onClose: () => void }) {
  const { title, found, span, onClose } = props;
  return (
    <tr className="ck-openrow">
      <td colSpan={span}>
        <section className="ck-under" aria-label="Findings">
          <div className="ck-underhead">
            <h2>{title}</h2>
            {found.count !== undefined && <span className="ck-count">Findings {found.count}</span>}
            {found.to && (
              <Link className="btn ghost ck-go" to={found.to}>
                Open in Review
              </Link>
            )}
            <button
              type="button"
              className="icon-btn panel-x"
              aria-label="Close the findings"
              onClick={onClose}
              {...tip('Close (Escape, or press the cell again)')}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {found.body}
        </section>
      </td>
    </tr>
  );
}

function Line(props: Omit<TableProps, 'group'> & { group: string; row: Row }) {
  const { columns, group, row, open, onOpen, found } = props;
  const name = `${group}, ${row.title}`;
  const at = columns.findIndex((c) => cellParam(row.key, c.key) === open);
  const column = row.cells[at] ? columns[at] : undefined;
  return (
    <Fragment>
      <tr className={column ? 'ck-row is-open' : 'ck-row'}>
        <th scope="row">{row.title}</th>
        {columns.map((c, i) => {
          const cell = row.cells[i];
          const id = cellParam(row.key, c.key);
          return (
            <td key={c.key} className={id === open && cell ? 'is-chosen' : undefined}>
              {cell ? (
                <CellButton
                  {...{ cell, name, id }}
                  column={c.label}
                  open={id === open}
                  onPress={() => onOpen(id === open ? undefined : id)}
                />
              ) : (
                <span className="ck-none">
                  <span className="ck-col">{c.label}</span>
                  <span>–</span>
                  <span className="sr-only">not expected</span>
                </span>
              )}
            </td>
          );
        })}
      </tr>
      {column && (
        <Under
          title={`${group} · ${row.title} · ${column.label}`}
          found={found(row.key, column.key)}
          span={columns.length + 1}
          onClose={() => onOpen(undefined)}
        />
      )}
    </Fragment>
  );
}

function Rows({ group, ...rest }: TableProps) {
  return (
    <tbody>
      <tr className="ck-group">
        <th scope="rowgroup" colSpan={rest.columns.length + 1}>
          {group.title}
        </th>
      </tr>
      {group.rows.map((row) => (
        <Line key={row.key} group={group.title} row={row} {...rest} />
      ))}
    </tbody>
  );
}

/** The totals, the lead at their right, and the table. `skins` is how many columns share a line of
    a narrow window. */
export function ChecksTable(props: {
  columns: Column[];
  groups: Group[];
  caption: string;
  lead: ReactNode;
  perLine: number;
  found: (row: string, column: string) => Found;
}) {
  const { columns, groups, caption, lead, perLine, found } = props;
  const [open, setOpen] = useParam(CELL);
  const [shown, setShown] = useParam(SHOW);
  const table = useRef<HTMLTableElement>(null);
  const show = totalsOf(groups).find((t) => t.kind === shown)?.kind;
  const close = () => {
    const cell = [...(table.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])].find(
      (b) => b.dataset.cell === open,
    );
    setOpen(undefined);
    cell?.focus();
  };
  useReviewKeys(open === null ? {} : { Escape: close });
  return (
    <>
      <div className="ck-sum">
        <Totals groups={groups} show={show} onShow={setShown} />
        <p className="ck-lead">{lead}</p>
      </div>
      <table ref={table} className="ck-table" style={{ '--per-line': perLine } as React.CSSProperties}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">State</th>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        {(show ? only(groups, show) : groups).map((group) => (
          <Rows
            key={group.id}
            {...{ columns, group, open, found }}
            onOpen={(cell) => (cell === undefined ? close() : setOpen(cell))}
          />
        ))}
      </table>
    </>
  );
}
