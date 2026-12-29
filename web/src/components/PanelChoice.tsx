/* A choice at the top of the left panel: a flat row naming what is chosen there and ▸, its menu at
   the panel's side as the mouse rests on it. Theme, and on a design Content. */
import { Icon, type IconName } from './Icon.js';
import { tip } from './HoverLabel.js';
import { MenuButton, type MenuEntry } from './Menu.js';

export function PanelChoice(props: {
  /** What the row is, which is what it reads: also the menu's accessible name. */
  label: string;
  icon: IconName;
  /** Told only to a screen reader: the menu ticks it and the caption names it. */
  chosen: string;
  entries: MenuEntry[];
}) {
  const { label, icon, chosen, entries } = props;
  return (
    <MenuButton
      className="st-pick st-row"
      aria-label={`${label}: ${chosen}`}
      // The row beside it already says the name, so the card opens straight on its choices.
      menu={{ heading: '', label, entries, place: 'side' }}
    >
      <span className="st-pick-ico">
        <Icon name={icon} />
      </span>
      <span className="st-pick-name">{label}</span>
      <Icon name="next" />
    </MenuButton>
  );
}

interface Choices {
  value: string;
  choices: readonly { id: string; label: string }[];
  onPick: (id: string) => void;
}

/** One of a list, the current one ticked. */
export const choiceRows = ({ value, choices, onPick }: Choices): MenuEntry[] =>
  choices.map((choice) => ({
    id: choice.id,
    name: choice.label,
    checked: choice.id === value,
    onPick: () => onPick(choice.id),
  }));

export function ListChoice({ label, icon, ...list }: Choices & { label: string; icon: IconName }) {
  const chosen = list.choices.find((c) => c.id === list.value)?.label ?? list.value;
  return <PanelChoice label={label} icon={icon} chosen={chosen} entries={choiceRows(list)} />;
}

/** A choice the view does not have keeps its row, off, and says why. */
export function ChoiceOff({ label, icon, why }: { label: string; icon: IconName; why: string }) {
  return (
    <button type="button" className="st-pick st-row" aria-disabled="true" {...tip(`${label}: ${why}`)}>
      <span className="st-pick-ico">
        <Icon name={icon} />
      </span>
      <span className="st-pick-name">{label}</span>
      <Icon name="next" />
    </button>
  );
}
