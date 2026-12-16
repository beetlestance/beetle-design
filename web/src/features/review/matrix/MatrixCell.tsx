import type { ChangeEntry, ChangeKind } from '../compare/matching.js';
import type { ReviewModel, Shot } from '../model.js';
import type { ChangesView } from './changes.js';
import type { CaseRow, Column, MatrixLayout } from './layout.js';

export interface CellProps {
  model: ReviewModel;
  layout: MatrixLayout;
  row: CaseRow;
  col: Column;
  colIndex: number;
  /** The cell's place for keyboard focus, `row:col`. */
  id: string;
  left: number;
  width: number;
  tabbable: boolean;
  onOpen: () => void;
  /** Changed since: what changed in this cell since Before. */
  changes?: ChangesView | undefined;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The flag a ringed cell carries. */
const FLAG: Partial<Record<ChangeKind, string>> = {
  changed: 'changed',
  added: 'added',
  ambiguous: 'ambiguous',
  removed: 'removed',
};

interface Described {
  label: string;
  className: string;
  thumbnail?: string | undefined;
  note?: string | undefined;
  findings: number;
  scanned: boolean;
  kind?: ChangeKind | undefined;
}

/** A removed row's cell: the capture only Before has, or nothing. */
function describeRemoved(entry: ChangeEntry | undefined, where: string, changes: ChangesView | undefined): Described {
  if (!entry) return { label: `${where}: no removed capture`, className: 'is-empty', findings: 0, scanned: true };
  return {
    label: `${where}: removed, only in ${changes?.before ?? 'Before'}`,
    className: 'has-shot chg-removed',
    thumbnail: changes?.thumbOf(entry),
    findings: 0,
    scanned: true,
    kind: 'removed',
  };
}

/** No shot here: expected and missing, or none expected. */
function describeEmpty(missing: boolean, where: string): Described {
  return {
    label: `${where}: ${missing ? 'missing' : 'no shot'}`,
    className: missing ? 'is-missing' : 'is-empty',
    note: missing ? 'missing' : undefined,
    findings: 0,
    scanned: true,
  };
}

/** What the cell says to a screen reader, and what its marks show. */
function describe({ model, layout, row, col, changes }: CellProps): Described {
  const where = [row.item.title, row.variant, col.skin.label, col.viewport.label].filter(Boolean).join(', ');
  if (row.removed) return describeRemoved(layout.removedAt(row, col), where, changes);
  const shot = layout.shotAt(row, col);
  if (!shot) return describeEmpty(layout.missingAt(row, col), where);
  return describeShot(model, shot, where, changes);
}

/** The kind first, then the findings: the order the flag and the count are drawn in, so the
    name contains the tile's visible text (WCAG 2.5.3). */
function statusOf(kind: ChangeKind | undefined, findings: number, scanned: boolean, before = ''): string[] {
  return [
    kind ?? '',
    findings > 0 ? plural(findings, 'finding') : '',
    scanned ? '' : 'not scanned',
    kind ? `since ${before}` : '',
  ].filter(Boolean);
}

function describeShot(model: ReviewModel, shot: Shot, where: string, changes: ChangesView | undefined): Described {
  const findings = model.findingsOf(shot.id).length;
  const scanned = model.scanned(shot.id);
  const kind = changes?.kindOf(shot.id);
  const status = statusOf(kind, findings, scanned, changes?.before);
  const thumbnail = model.picture(shot).thumbnail;
  return {
    label: status.length ? `${where}: ${status.join(', ')}` : where,
    className: `has-shot${kind ? ` chg-${kind}` : ''}`,
    thumbnail,
    note: thumbnail ? undefined : 'no thumbnail',
    findings,
    scanned,
    kind,
  };
}

/** One tile of a row's strip: the thumbnail (never the full image), or an outline where no shot
    is. Marks use the status colours only: a dot for findings, a ring for not scanned; while
    Changed since is on, a ring and a flag for what changed and a dim tile for what did not. */
export function MatrixCell(props: CellProps) {
  const { colIndex, id, left, width, tabbable, onOpen } = props;
  const cell = describe(props);
  return (
    <div
      role="gridcell"
      aria-colindex={colIndex + 2}
      aria-label={cell.label}
      tabIndex={tabbable ? 0 : -1}
      data-cell={id}
      className={`mx-cell ${cell.className}`}
      style={{ left, width }}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
    >
      <Content {...cell} />
    </div>
  );
}

function Content({ thumbnail, note, findings, scanned, kind }: Described) {
  const flag = kind && FLAG[kind];
  return (
    <>
      {thumbnail && <img src={thumbnail} alt="" loading="lazy" decoding="async" draggable={false} />}
      {note && <span className="mx-note">{note}</span>}
      {flag && (
        // The flag's word is drawn by CSS from data-flag, so the tile's text stays the findings
        // count alone and the cell's name contains it (WCAG 2.5.3); the name says the kind.
        <span className={`cmp-flag k-${kind}`} data-flag={flag} aria-hidden="true" />
      )}
      {(findings > 0 || !scanned) && (
        <span className="mx-marks" aria-hidden="true">
          {findings > 0 && <span className="mx-mark is-fail">{findings}</span>}
          {!scanned && <span className="mx-mark is-unscanned" title="Not scanned" />}
        </span>
      )}
    </>
  );
}
