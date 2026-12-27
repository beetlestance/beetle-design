/* The chosen problem: the picture with the part marked, where it happens and the way to Review. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cutTip } from '../../components/HoverLabel.js';
import { Badge } from './ProblemList.js';
import type { Problem } from './problems.js';

/** A problem looked at in one of its places. */
export interface Shown {
  /** The heading, where it says more than the list's line. */
  title?: string;
  /** "Inbox · default". */
  at: string;
  picture: ReactNode;
  /** Which part is marked, in words. */
  on?: ReactNode;
  more?: ReactNode;
  /** Review at this place; undefined where Review has nothing to open. */
  to?: string | undefined;
  /** What that link says, where it is not to Review. */
  go?: string | undefined;
}

export function NoPicture({ children }: { children: ReactNode }) {
  return <p className="ck-nopic">{children}</p>;
}

export function Detail({ problem, show }: { problem: Problem; show: (place: string) => Shown }) {
  const [asked, setPlace] = useState<string>();
  const place = problem.places.find((p) => p.key === asked)?.key ?? problem.places[0]?.key ?? '';
  const shown = show(place);
  return (
    <div className="ck-pane">
      <p className="ck-kind">
        <Badge severity={problem.severity} />
        <span>{problem.kind}</span>
      </p>
      <h2>{shown.title ?? problem.title}</h2>
      <p className="ck-at">{shown.at}</p>
      {shown.picture}
      {shown.on}
      {problem.places.length > 0 && (
        <div className="ck-places" role="group" aria-label="Where it happens">
          {problem.places.map((p) => (
            <button
              key={p.key}
              type="button"
              className="dz-chip"
              aria-pressed={p.key === place}
              {...cutTip(p.label)}
              onClick={() => setPlace(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      {shown.more}
      {shown.to !== undefined && (
        <div className="ck-go">
          <Link className="btn" to={shown.to}>
            {shown.go ?? 'Open in Review'}
          </Link>
        </div>
      )}
    </div>
  );
}
