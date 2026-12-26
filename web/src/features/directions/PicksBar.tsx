/* In the bottom bar while there are picks: how many, what they are with a way to take each back,
   and making the next version from them. */
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';

interface Props {
  /** Each pick as said: "Inbox · Warm paper". */
  picks: { screen: string; said: string }[];
  onRemove: (screen: string) => void;
  onMake: (from: Element) => void;
}

export function PicksBar({ picks, onRemove, onMake }: Props) {
  const entries: MenuEntry[] = [
    ...picks.map(({ screen, said }) => ({
      id: screen,
      name: said,
      status: 'Remove',
      stays: true,
      onPick: () => onRemove(screen),
    })),
    'line',
    { id: 'make:', name: 'Make next version', onPick: onMake },
  ];
  return (
    <div className="vr-picks" role="group" aria-label="Picked screens">
      <MenuButton className="btn ghost" menu={{ heading: 'Picked screens', entries, place: 'above' }}>
        {picks.length} picked
        <Icon name="down" />
      </MenuButton>
      <button type="button" className="btn vr-make" onClick={(event) => onMake(event.currentTarget)}>
        Make next version
      </button>
    </div>
  );
}
