/* The design's state in Compare with design, as a menu that goes to another one, on both sides. */
import type { Design } from '../../design/model.js';
import { statesOf, type Pairing, type Unit } from '../../sides/pairing.js';
import { Icon } from '../../../components/Icon.js';
import { MenuButton } from '../../../components/Menu.js';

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
  const entries = units.map((unit) => ({
    id: unit.key,
    name: unit.name,
    status: unit.item ? undefined : 'not implemented',
    checked: unit.key === current,
    onPick: () => onOpen(unit),
  }));
  return (
    <span className="dz-pickwrap sd-pair">
      <MenuButton
        className="dz-pick"
        aria-label={`Design state: ${label}`}
        menu={{ heading: 'Go to a state', entries }}
      >
        <span>{label}</span>
        <Icon name="down" />
      </MenuButton>
    </span>
  );
}
