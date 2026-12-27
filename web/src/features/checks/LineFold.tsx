/* A fold under Checks' list: what is worth knowing and is no problem of a screen. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Line {
  key: string;
  title: string;
  detail: string;
  to?: string | undefined;
}

const FIRST = 12;

function Said({ line, listed }: { line: Line; listed: boolean | undefined }) {
  const said = (
    <>
      <b>{line.title}</b>
      {line.detail !== '' && <span>{line.detail}</span>}
    </>
  );
  if (line.to === undefined) return <span>{said}</span>;
  if (!listed) return <Link to={line.to}>{said}</Link>;
  return (
    <>
      <span>{said}</span>
      <Link className="btn ghost" to={line.to} aria-label={`Open ${line.title}`}>
        Open
      </Link>
    </>
  );
}

/** The line that opens and shuts a fold under the list. */
export function FoldHead({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="ck-gaphead" aria-expanded={open} onClick={onToggle}>
      <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      {label}
    </button>
  );
}

/** `listed`: the fold says how many it holds, and each line has its own button. */
export function LineFold(props: { title: string; lines: Line[]; note?: ReactNode; listed?: boolean }) {
  const { title, lines, note, listed } = props;
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  if (lines.length === 0) return null;
  return (
    <div className="ck-gap">
      <FoldHead label={listed ? `${title} ${lines.length}` : title} open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <>
          {note}
          <ul className="ck-gaplines">
            {(all ? lines : lines.slice(0, FIRST)).map((line) => (
              <li key={line.key}>
                <Said line={line} listed={listed} />
              </li>
            ))}
          </ul>
          {lines.length > FIRST && (
            <button type="button" className="btn ghost" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${lines.length}`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
