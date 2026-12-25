/* The states of the screen under review, at the left of Review in a project that also has a design:
   the design's states, implemented or not, and the cases the design does not have. */
import { Icon } from '../../components/Icon.js';
import { useSheet } from '../design/useSheet.js';
import type { Group, Unit } from '../sides/pairing.js';
import { RailScreens } from '../sides/RailScreens.js';
import { StateRow } from '../sides/StateRow.js';
import { markOf, STATUS_LABEL, type Status } from './reviewState.js';

export function CaseRail(props: {
  group: Group;
  current: string | undefined;
  statusOf: (caseId: string) => Status | undefined;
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
  const { group, current, statusOf, onPick, onScreen, onMatrix, onDetails, detailsOpen, open, onClose } = props;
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
          const status = unit.item && statusOf(unit.item.id);
          return (
            <StateRow
              key={unit.key}
              title={unit.title}
              current={unit.key === current}
              mark={unit.item ? `crumb-mark is-${markOf(status)}` : 'dz-mark is-none'}
              note={unit.item ? undefined : 'not implemented'}
              spoken={status && status !== 'undecided' ? `, ${STATUS_LABEL[status]}` : undefined}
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
