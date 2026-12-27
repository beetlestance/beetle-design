import type { ChangeEntry, ChangeKind } from '../compare/matching.js';
import type { Missing, ReviewModel, Shot } from '../model.js';
import { labelOf } from '../selection.js';
import type { ChangesView } from './changes.js';
import type { CaseRow, Column, MatrixLayout } from './layout.js';
import { holdPicture } from './pictures.js';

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
  /** Stacked: the cell's line below the case's name; otherwise it fills the row. */
  top?: number | undefined;
  height?: number | undefined;
  tabbable: boolean;
  onOpen: () => void;
  /** Changed since: what changed in this cell since Before. */
  changes?: ChangesView | undefined;
}

/** Narrower than this even single words break apart, so a slot shows its outline only. */
const WORD_WIDTH = 56;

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
  /** A note the cell is too narrow to draw. */
  title?: string | undefined;
  findings: number;
  scanned: boolean;
  kind?: ChangeKind | undefined;
  /** "changed in run": the shot's comparison failed in the run that made the bundle. */
  run?: string | undefined;
  /** The case is a known issue, said on its first picture. */
  known?: boolean | undefined;
}

/** A removed row's cell: the capture only Before has, or nothing. */
function describeRemoved(entry: ChangeEntry | undefined, where: string, changes: ChangesView | undefined): Described {
  if (!entry) return { label: `${where}: no removed capture`, className: 'is-empty', findings: 0, scanned: true };
  return {
    label: `${where}: removed`,
    className: 'has-shot chg-removed',
    thumbnail: changes?.thumbOf(entry),
    findings: 0,
    scanned: true,
    kind: 'removed',
  };
}

/** No shot here: expected and missing (with the skin that has it), else not captured, whether on
    purpose or because the case expects nothing in this skin or at this viewport. */
function describeEmpty(model: ReviewModel, missing: Missing | undefined, where: string): Described {
  const has = missing?.has && `${labelOf(model.skins, missing.has)} has it`;
  const note = missing ? ['missing', has].filter(Boolean).join(' · ') : 'not captured';
  return {
    label: `${where}: ${note}`,
    className: missing ? 'is-missing' : 'is-empty',
    note,
    findings: 0,
    scanned: true,
  };
}

/** What the cell says to a screen reader, and what its marks show. */
function describe({ model, layout, row, col, width, changes }: CellProps): Described {
  const where = [row.item.title, row.variant, col.skin.label, col.viewport.label].filter(Boolean).join(', ');
  if (row.removed) return describeRemoved(layout.removedAt(row, col), where, changes);
  const shot = layout.shotAt(row, col);
  if (!shot && model.absent?.has(row.item.id))
    return {
      label: `${where}: no screenshot`,
      className: 'is-empty',
      findings: 0,
      scanned: true,
    };
  if (!shot) {
    const empty = describeEmpty(model, layout.missingAt(row, col), where);
    return width < WORD_WIDTH ? { ...empty, note: undefined, title: empty.note } : empty;
  }
  const cell = describeShot(model, shot, where, changes);
  const first = layout.columns.find((c) => layout.shotAt(row, c)) === col;
  if (!row.firstVariant || !first || !model.problemsOf(row.item.id).known) return cell;
  return { ...cell, label: `known issue · ${cell.label}`, known: true };
}

/** The kind first, then the findings: the order the flag and the count are drawn in, so the
    name contains the tile's visible text (WCAG 2.5.3). Changed since names the revision. */
function statusOf(kind: string | undefined, findings: number, scanned: boolean): string[] {
  return [kind ?? '', findings > 0 ? plural(findings, 'finding') : '', scanned ? '' : 'not scanned'].filter(Boolean);
}

function describeShot(model: ReviewModel, shot: Shot, where: string, changes: ChangesView | undefined): Described {
  const findings = model.findingsOf(shot.id).length;
  const scanned = model.scanned(shot.id);
  const kind = changes?.kindOf(shot.id);
  // A comparison that failed in the run that made the bundle, unless Changed since says more.
  const run = !kind && shot.evidence ? 'changed in run' : undefined;
  const status = statusOf(kind ?? run, findings, scanned);
  const thumbnail = model.picture(shot).thumbnail;
  return {
    label: status.length ? `${where}: ${status.join(', ')}` : where,
    className: `has-shot${kind ? ` chg-${kind}` : run ? ' chg-changed' : ''}`,
    thumbnail,
    note: thumbnail ? undefined : model.revision.cleared ? 'cleared' : 'no thumbnail',
    findings,
    scanned,
    kind,
    run,
  };
}

/** One tile of a row's strip: the thumbnail (never the full image), or an outline where no shot
    is. Marks use the status colours only: a dot for findings, a ring for not scanned; while
    Changed since is on, a ring and a flag for what changed and a dim tile for what did not. */
export function MatrixCell(props: CellProps) {
  const { colIndex, id, left, width, top, height, tabbable, onOpen } = props;
  const cell = describe(props);
  return (
    <div
      role="gridcell"
      aria-colindex={colIndex + 2}
      aria-label={cell.label}
      title={cell.title}
      tabIndex={tabbable ? 0 : -1}
      data-cell={id}
      className={`mx-cell ${cell.className}`}
      style={{ left, width, top, height }}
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

function Marks({ findings, scanned }: Pick<Described, 'findings' | 'scanned'>) {
  if (findings === 0 && scanned) return null;
  return (
    <span className="mx-marks" aria-hidden="true">
      {findings > 0 && <span className="mx-mark is-fail">{findings}</span>}
      {!scanned && <span className="mx-mark is-unscanned" title="Not scanned" />}
    </span>
  );
}

function Content({ thumbnail, note, findings, scanned, kind, run, known }: Described) {
  const flag = kind ? FLAG[kind] : run;
  return (
    <>
      {thumbnail && (
        // The grid holds only the rows near the screen, so the image neither waits nor is put off.
        <img
          src={thumbnail}
          alt=""
          decoding="sync"
          draggable={false}
          onLoad={(event) => holdPicture(event.currentTarget)}
        />
      )}
      {note && <span className="mx-note">{note}</span>}
      {known && <span className="mx-known">known issue</span>}
      {flag && (
        // The flag's word is drawn by CSS from data-flag, so the tile's text stays the findings
        // count alone and the cell's name contains it (WCAG 2.5.3); the name says the kind.
        <span className={`cmp-flag k-${kind ?? 'changed'}`} data-flag={flag} aria-hidden="true" />
      )}
      <Marks findings={findings} scanned={scanned} />
    </>
  );
}
