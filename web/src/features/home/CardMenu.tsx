/* A card's quiet menu: when its version arrived, for touch, then moving and removing it. */
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { Icon } from '../../components/Icon.js';

export type CardAction = ((opener: HTMLElement) => void) | undefined;

interface Props {
  name: string;
  meta: string;
  onMove: CardAction;
  onRemove: CardAction;
}

export function CardMenu({ name, meta, onMove, onRemove }: Props) {
  const entries: MenuEntry[] = [];
  if (onMove) entries.push({ id: 'move', name: 'Move to another organisation', onPick: onMove });
  if (onRemove) entries.push({ id: 'remove', name: 'Remove', icon: 'trash', onPick: onRemove });
  return (
    <div className="home-more">
      <MenuButton
        className="icon-btn home-morebtn"
        aria-label={`More for ${name}`}
        hover="More"
        menu={{ heading: meta, label: name, entries }}
      >
        <Icon name="more" />
      </MenuButton>
    </div>
  );
}
