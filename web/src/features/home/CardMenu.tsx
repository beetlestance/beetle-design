/* A card's quiet menu, for whoever may move or remove it: its settings, moving and removing it. */
import { useNavigate } from 'react-router-dom';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { Icon } from '../../components/Icon.js';

export type CardAction = ((opener: HTMLElement) => void) | undefined;

interface Props {
  id: string;
  name: string;
  onMove: CardAction;
  onRemove: CardAction;
}

export function CardMenu({ id, name, onMove, onRemove }: Props) {
  const navigate = useNavigate();
  const settings = () => void navigate(`/projects/${encodeURIComponent(id)}/settings`);
  const entries: MenuEntry[] = [{ id: 'settings', name: 'Settings', onPick: settings }];
  if (onMove) entries.push({ id: 'move', name: 'Move to another organisation', onPick: onMove });
  if (onRemove) entries.push({ id: 'remove', name: 'Remove', icon: 'trash', onPick: onRemove });
  return (
    <div className="home-more">
      <MenuButton
        className="icon-btn home-morebtn"
        aria-label={`${name}: more`}
        hover="More"
        menu={{ label: name, entries }}
      >
        <Icon name="more" />
      </MenuButton>
    </div>
  );
}
