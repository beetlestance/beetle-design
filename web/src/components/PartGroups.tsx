/* The rows above the screens for states one part alone changed: a fold arrow, and the part, which a
   press shows. Open, its states stand under their screens. Styles: styles/tree.css. */
import type { ReactNode } from 'react';
import { Icon } from './Icon.js';
import { MARK_WORDS, type PartGroup, type TreeScreen } from './screenRows.js';

function Part({ part, row }: { part: PartGroup; row: (screen: TreeScreen) => ReactNode }) {
  const { key, title, mark, note, current, open, screens, onPick, onToggle } = part;
  return (
    <li className="st-part">
      <div className="st-partline">
        <button
          type="button"
          className="st-partfold"
          aria-expanded={open}
          aria-label={`States changed by ${title}`}
          onClick={onToggle}
        >
          <span className="st-chev">
            <Icon name="next" />
          </span>
        </button>
        <button type="button" className="st-row st-partrow" aria-current={current} onClick={onPick}>
          <span className={`crumb-mark is-${mark}`} aria-hidden="true" />
          {/* Its own words say "approved"; a count of states says no status. */}
          {mark !== 'approved' && <span className="sr-only">{MARK_WORDS[mark]}, </span>}
          <span className="dz-stname">{title}</span>
          <span className="dz-fails">{note}</span>
        </button>
      </div>
      {/* A screen folds here apart from its row below. */}
      {open && <ul>{screens.map((screen) => row({ ...screen, id: `${key} ${screen.id}` }))}</ul>}
    </li>
  );
}

export const PartGroups = ({ groups, row }: { groups: PartGroup[]; row: (screen: TreeScreen) => ReactNode }) =>
  groups.map((part) => <Part key={part.key} part={part} row={row} />);
