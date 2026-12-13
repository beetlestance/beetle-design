import type { ReviewModel } from '../model.js';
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
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the cell says to a screen reader, and what its marks show. */
function describe({ model, layout, row, col }: Pick<CellProps, 'model' | 'layout' | 'row' | 'col'>) {
  const shot = layout.shotAt(row, col);
  const where = [row.item.title, row.variant, col.skin.label, col.viewport.label].filter(Boolean).join(', ');
  if (!shot) {
    const missing = layout.missingAt(row, col);
    return {
      shot,
      missing,
      findings: 0,
      scanned: true,
      label: `${where}: ${missing ? 'missing' : 'no shot'}`,
    } as const;
  }
  const findings = model.findingsOf(shot.id).length;
  const scanned = model.scanned(shot.id);
  const status = [findings > 0 ? plural(findings, 'finding') : '', scanned ? '' : 'not scanned'].filter(Boolean);
  return { shot, missing: false, findings, scanned, label: status.length ? `${where}: ${status.join(', ')}` : where };
}

/** One tile of a row's strip: the thumbnail (never the full image), or an outline where no shot
    is. Marks use the status colours only: a dot for findings, a ring for not scanned. */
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
      className={`mx-cell ${cell.shot ? 'has-shot' : cell.missing ? 'is-missing' : 'is-empty'}`}
      style={{ left, width }}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
    >
      <Content model={props.model} {...cell} />
    </div>
  );
}

function Content({ model, shot, missing, findings, scanned }: { model: ReviewModel } & ReturnType<typeof describe>) {
  const thumbnail = shot && model.picture(shot).thumbnail;
  return (
    <>
      {thumbnail && <img src={thumbnail} alt="" loading="lazy" decoding="async" draggable={false} />}
      {shot && !thumbnail && <span className="mx-note">no thumbnail</span>}
      {missing && <span className="mx-note">missing</span>}
      {(findings > 0 || !scanned) && (
        <span className="mx-marks" aria-hidden="true">
          {findings > 0 && <span className="mx-mark is-fail">{findings}</span>}
          {!scanned && <span className="mx-mark is-unscanned" title="Not scanned" />}
        </span>
      )}
    </>
  );
}
