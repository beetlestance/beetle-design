/* The design's state in Compare with design, as a menu that goes to another one, on both sides.
   It only navigates: what a screenshot is paired with is corrected from "⋯" (`PairDialog`). */
import type { Design } from '../../design/model.js';
import { statesOf, type Pairing, type Unit } from '../../sides/pairing.js';
import { PopPick } from './PopPick.js';

export function StatePick(props: {
  design: Design;
  pairing: Pairing;
  /** The key of the state on view. */
  current: string;
  onOpen: (unit: Unit) => void;
}) {
  const { design, pairing, current, onOpen } = props;
  const ref = pairing.unitOf(current)?.ref;
  const label = ref === undefined ? 'Not in the design' : (statesOf(design).find((s) => s.id === ref)?.label ?? ref);
  const units = pairing.groups.flatMap((g) => g.units).filter((u) => u.ref !== undefined);
  return (
    <PopPick
      className="sd-pair"
      plain
      name={`Design state: ${label}`}
      menu="Go to a state"
      width={320}
      label={<span>{label}</span>}
    >
      {(close) =>
        units.map((unit) => (
          <button
            key={unit.key}
            type="button"
            role="menuitemradio"
            aria-checked={unit.key === current}
            onClick={() => {
              close();
              onOpen(unit);
            }}
          >
            {unit.name}
            {!unit.item && <span className="sd-absent">not implemented</span>}
          </button>
        ))
      }
    </PopPick>
  );
}
