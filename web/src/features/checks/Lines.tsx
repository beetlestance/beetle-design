/* A list under the Checks table: what has no place in a cell. An empty one is not drawn. */
import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Line {
  key: string;
  title: string;
  detail: string;
  to?: string | undefined;
}

const FIRST = 8;

export function Lines({ title, lines, after }: { title: string; lines: Line[]; after?: ReactNode }) {
  const [all, setAll] = useState(false);
  const id = useId();
  if (lines.length === 0) return null;
  return (
    <section className="ck-extra" aria-labelledby={id}>
      <h2 id={id}>
        {title} <span>{lines.length}</span>
      </h2>
      <ul className="ck-lines">
        {(all ? lines : lines.slice(0, FIRST)).map((line) => (
          <li key={line.key}>
            <b>{line.title}</b>
            <span>{line.detail}</span>
            {line.to && (
              <Link className="btn ghost" to={line.to} aria-label={`Open ${line.title}`}>
                Open
              </Link>
            )}
          </li>
        ))}
      </ul>
      {lines.length > FIRST && (
        <button type="button" className="btn ghost ck-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${lines.length}`}
        </button>
      )}
      {after}
    </section>
  );
}
