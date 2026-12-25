/* What a cell of Checks says, worst thing first, on both sides. */

export type Kind =
  | 'missing'
  | 'unloadable'
  | 'errors'
  | 'warnings'
  | 'notices'
  | 'ok'
  | 'uncaptured'
  | 'unscanned'
  | 'unchecked'
  | 'checking';

export interface Cell {
  kind: Kind;
  word: string;
}

export interface Row {
  key: string;
  title: string;
  /** One per column; undefined where nothing is expected. */
  cells: (Cell | undefined)[];
}

export interface Group {
  id: string;
  title: string;
  rows: Row[];
}

export interface Column {
  key: string;
  label: string;
}

export const TONE: Record<Kind, string> = {
  missing: 'is-fail',
  unloadable: 'is-fail',
  errors: 'is-fail',
  warnings: 'is-warn',
  notices: 'is-info',
  ok: 'is-ok',
  uncaptured: 'is-idle',
  unscanned: 'is-idle',
  unchecked: 'is-warn',
  checking: 'is-idle',
};

const counted = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Findings by how bad they are: errors are said before warnings, warnings before notices. */
export function cellOf(errors: number, warnings: number, notices: number): Cell {
  if (errors > 0) return { kind: 'errors', word: counted(errors, 'error') };
  if (warnings > 0) return { kind: 'warnings', word: counted(warnings, 'warning') };
  if (notices > 0) return { kind: 'notices', word: counted(notices, 'notice') };
  return { kind: 'ok', word: 'nothing found' };
}

export const MISSING: Cell = { kind: 'missing', word: 'missing' };
export const UNSCANNED: Cell = { kind: 'unscanned', word: 'not scanned' };

/** The totals over the table, in the order they are shown. */
const TOTALS: [Kind, (n: number) => string][] = [
  ['missing', (n) => `${n} missing`],
  ['unloadable', (n) => `${n} ${n === 1 ? 'does' : 'do'} not load`],
  ['errors', (n) => `${n} with errors`],
  ['warnings', (n) => `${n} with warnings`],
  ['notices', (n) => `${n} with notices`],
  ['ok', (n) => `${n} with nothing found`],
  ['uncaptured', (n) => `${n} not captured`],
  ['unchecked', (n) => `${n} not checked`],
  ['unscanned', (n) => `${n} not scanned`],
];

export function totalsOf(groups: readonly Group[]): { kind: Kind; text: string }[] {
  const count = new Map<Kind, number>();
  for (const group of groups)
    for (const row of group.rows)
      for (const cell of row.cells) if (cell) count.set(cell.kind, (count.get(cell.kind) ?? 0) + 1);
  return TOTALS.flatMap(([kind, text]) => {
    const n = count.get(kind);
    return n ? [{ kind, text: text(n) }] : [];
  });
}

/** Only the rows that have a cell of `kind`, and only the groups that keep a row. */
export const only = (groups: readonly Group[], kind: Kind): Group[] =>
  groups.flatMap((group) => {
    const rows = group.rows.filter((row) => row.cells.some((cell) => cell?.kind === kind));
    return rows.length > 0 ? [{ ...group, rows }] : [];
  });
