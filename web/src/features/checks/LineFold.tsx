/* A fold under Checks' list: what is worth knowing and is no problem of a screen. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Fold } from '../../components/Fold.js';

export interface Line {
  key: string;
  title: string;
  detail: string;
  to?: string | undefined;
}

const FIRST = 12;

export function LineFold({ title, lines, note }: { title: string; lines: Line[]; note?: ReactNode }) {
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  if (lines.length === 0) return null;
  return (
    <div className="ck-fold">
      <Fold label={`${title} ${lines.length}`} open={open} onToggle={() => setOpen(!open)}>
        {note}
        <ul className="ck-lines">
          {(all ? lines : lines.slice(0, FIRST)).map((line) => (
            <li key={line.key}>
              <span>
                <b>{line.title}</b>
                <span>{line.detail}</span>
              </span>
              {line.to !== undefined && (
                <Link className="btn ghost" to={line.to} aria-label={`Open ${line.title}`}>
                  Open
                </Link>
              )}
            </li>
          ))}
        </ul>
        {lines.length > FIRST && (
          <button type="button" className="btn ghost" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${lines.length}`}
          </button>
        )}
      </Fold>
    </div>
  );
}
