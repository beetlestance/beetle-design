/* The screen picker in the path, for either side: every screen of the project, those the side on
   view lacks named as such, and the way back to Matrix. */
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';

export interface ScreenChoice {
  id: string;
  title: string;
  /** Said beside it when the side on view does not have it. */
  absent?: string | undefined;
}

export function ScreenMenu(props: {
  screens: ScreenChoice[];
  current: string | undefined;
  /** What the path says when `current` is not among them. */
  label: string;
  onPick: (id: string) => void;
  onAll?: (() => void) | undefined;
  /** What is listed, when it is not screens. */
  heading?: string | undefined;
}) {
  const { screens, current, onPick, onAll, heading } = props;
  const one = heading === undefined ? 'Screen' : heading.replace(/s$/, '');
  const title = screens.find((s) => s.id === current)?.title ?? props.label;
  const entries: MenuEntry[] = screens.map((s) => ({
    id: s.id,
    name: s.title,
    status: s.absent,
    checked: s.id === current,
    onPick: () => {
      if (s.id !== current) onPick(s.id);
    },
  }));
  if (onAll) entries.push('line', { id: ' all', name: 'All screens (Matrix)', onPick: onAll });
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      <span className="dz-pickwrap">
        <MenuButton
          className="dz-pick is-screen"
          aria-label={`${one} ${title}`}
          menu={{ heading: heading ?? 'Screens', entries }}
        >
          <span>{title}</span>
          <Icon name="down" />
        </MenuButton>
      </span>
    </>
  );
}
