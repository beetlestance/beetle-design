/* The chosen problem: the picture with the part marked, where it happens and the way to Review. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { MenuButton } from '../../components/Menu.js';
import { StateSteps } from '../../components/StateSteps.js';
import { Badge } from './ProblemList.js';
import type { Place, Problem } from './problems.js';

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

/** Where it happens: one place at a time, stepped through or picked from a menu. */
function Places({ places, at, onPick }: { places: Place[]; at: string; onPick: (key: string) => void }) {
  const i = places.findIndex((p) => p.key === at);
  const label = places[i]?.label;
  if (label === undefined) return null;
  if (places.length === 1) return <span className="ck-place">{label}</span>;
  return (
    <>
      <StateSteps
        at={i}
        total={places.length}
        previous={places[i - 1]?.label}
        next={places[i + 1]?.label}
        onStep={(by) => {
          const to = places[i + by];
          if (to) onPick(to.key);
        }}
        noun="place"
        keyless
      />
      <span className="dz-pickwrap">
        <MenuButton
          className="dz-pick"
          aria-label={`Where it happens: ${label}`}
          menu={{
            heading: 'Where it happens',
            entries: places.map((p) => ({
              id: p.key,
              name: p.label,
              checked: p.key === at,
              onPick: () => onPick(p.key),
            })),
          }}
        >
          <span>{label}</span>
          <Icon name="down" />
        </MenuButton>
      </span>
    </>
  );
}

export function Detail({ problem, show }: { problem: Problem; show: (place: string) => Shown }) {
  const [asked, setPlace] = useState<string>();
  const place = problem.places.find((p) => p.key === asked)?.key ?? problem.places[0]?.key ?? '';
  const shown = show(place);
  return (
    <>
      <div className="ck-pane">
        <p className="ck-kind">
          <Badge severity={problem.severity} />
          <span>{problem.kind}</span>
        </p>
        <h2>{shown.title ?? problem.title}</h2>
        <p className="ck-at">{shown.at}</p>
        {shown.picture}
        {shown.on}
        {shown.more}
      </div>
      <div className={problem.places.length > 0 ? 'ck-go' : 'ck-go is-bare'}>
        <Places places={problem.places} at={place} onPick={setPlace} />
        {shown.to !== undefined && (
          <Link className="btn" to={shown.to}>
            {shown.go ?? 'Open in Review'}
          </Link>
        )}
      </div>
    </>
  );
}
