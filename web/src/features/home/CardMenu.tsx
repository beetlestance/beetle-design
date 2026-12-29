/* A card's quiet menu: moving and removing it. */
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { Icon } from '../../components/Icon.js';

export type CardAction = ((opener: HTMLElement) => void) | undefined;

interface Props {
  name: string;
  onMove: CardAction;
  onRemove: CardAction;
}

export function CardMenu({ name, onMove, onRemove }: Props) {
  const entries: MenuEntry[] = [];
  if (onMove) entries.push({ id: 'move', name: 'Move to another organisation', onPick: onMove });
  if (onRemove) entries.push({ id: 'remove', name: 'Remove', icon: 'trash', onPick: onRemove });
  const does = [onMove && 'move', onRemove && 'remove'].filter(Boolean).join(' or ');
  const said = does.charAt(0).toUpperCase() + does.slice(1);
  return (
    <div className="home-more">
      <MenuButton
        className="icon-btn home-morebtn"
        aria-label={`${name}: ${does}`}
        hover={said}
        menu={{ label: name, entries }}
      >
        <Icon name="more" />
      </MenuButton>
    </div>
  );
}
