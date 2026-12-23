/* The states of the screen under review, at the left of Review in a project that also has a design:
   the design's states, implemented or not, and the cases the design does not have. */
import { Icon } from '../../components/Icon.js';
import { useSheet } from '../design/useSheet.js';
import type { Group, Unit } from '../sides/pairing.js';
import { RailScreens } from '../sides/RailScreens.js';
import { StateRow } from '../sides/StateRow.js';
import type { Decision } from './reviewState.js';

const DECIDED: Record<Decision, string> = { approved: ', approved', changes: ', changes requested' };

export function CaseRail(props: {
  group: Group;
  current: string | undefined;
  decisionOf: (caseId: string) => Decision | undefined;
  onPick: (unit: Unit) => void;
  onScreen: (group: Group) => void;
  onMatrix: () => void;
  /** Undefined for a state that is not implemented: there is no case to describe. */
  onDetails: (() => void) | undefined;
  detailsOpen: boolean;
  /** The narrow layout's sheet. */
  open: boolean;
  onClose: () => void;
}) {
  const { group, current, decisionOf, onPick, onScreen, onMatrix, onDetails, detailsOpen, open, onClose } = props;
  const sheet = useSheet(open, onClose);
  return (
    <aside ref={sheet} className={open ? 'dz-rail dz-states is-open' : 'dz-rail dz-states'} aria-label="States">
      <div className="dz-rail-head">
        <button type="button" className="dz-back" onClick={onMatrix}>
          <Icon name="prev" />
          Matrix
        </button>
        <button type="button" className="btn ghost dz-close" onClick={onClose}>
          Close
        </button>
      </div>
      <h2>{group.title}</h2>
      <ul>
        {group.units.map((unit) => {
          const decision = unit.item && decisionOf(unit.item.id);
          return (
            <StateRow
              key={unit.key}
              title={unit.title}
              current={unit.key === current}
              mark={unit.item ? `crumb-mark is-${decision ?? 'none'}` : 'dz-mark is-none'}
              note={unit.item ? undefined : 'not implemented'}
              spoken={decision && DECIDED[decision]}
              onPick={() => onPick(unit)}
            />
          );
        })}
      </ul>
      <RailScreens current={group.id} onPick={onScreen} />
      {onDetails && (
        <button
          type="button"
          className="btn ghost sd-details"
          aria-expanded={detailsOpen}
          aria-controls="case-details"
          onClick={onDetails}
        >
          Case details
        </button>
      )}
    </aside>
  );
}
