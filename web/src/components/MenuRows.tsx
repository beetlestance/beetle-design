/* One row of a menu, and what a menu is made of. A row is an action, a link, a choice (one of a
   set, or a switch), or one that opens a second card. */
import { useId, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { plainTip } from './HoverLabel.js';
import { Icon, type IconName } from './Icon.js';
import { useShortcutSettings } from './settings.js';
import { ariaKey, keyCaps } from './shortcuts.js';

export interface MenuRow {
  id: string;
  name: string;
  icon?: IconName | undefined;
  /** Grey, at the right. */
  status?: string | undefined;
  /** What more there is to say of the row, as its hover label. */
  hint?: string | undefined;
  /** Why it cannot be chosen, as its hover label. */
  off?: string | undefined;
  /** A single-key shortcut's default name, shown at the right. */
  keys?: string | undefined;
  /** Given, the row is a choice: of one set, or with `toggle` a switch of its own. */
  checked?: boolean | undefined;
  toggle?: boolean | undefined;
  /** The menu stays open when it is chosen. */
  stays?: boolean | undefined;
  /** Makes the row a link. */
  to?: string | undefined;
  /** `opener` is the menu's button, where focus is by now. */
  onPick?: ((opener: HTMLButtonElement) => void) | undefined;
  /** A second card, beside this row. */
  menu?: { heading: string; entries: MenuEntry[] } | undefined;
}

/** A row, a line between groups, or a grey heading over the rows after it. */
export type MenuEntry = MenuRow | 'line' | { head: string };

export const isRow = (entry: MenuEntry): entry is MenuRow => typeof entry === 'object' && 'id' in entry;

const roleOf = ({ checked, toggle }: MenuRow) =>
  checked === undefined ? 'menuitem' : toggle ? 'menuitemcheckbox' : 'menuitemradio';

function RowText({ row, icons }: { row: MenuRow; icons: boolean }) {
  const settings = useShortcutSettings();
  return (
    <>
      {icons && <span className="menu-ico">{row.icon && <Icon name={row.icon} />}</span>}
      <span className="menu-name">{row.name}</span>
      {row.status && <span className="menu-status">{row.status}</span>}
      {row.keys && !row.checked && (
        <span className="menu-keys" aria-hidden="true">
          {keyCaps(row.keys, settings)?.map((cap) => (
            <kbd key={cap}>{cap}</kbd>
          ))}
        </span>
      )}
      {row.checked && (
        <span className="menu-tick" aria-hidden="true">
          ✓
        </span>
      )}
      {row.menu && (
        <span className="menu-arrow">
          <Icon name="next" />
        </span>
      )}
    </>
  );
}

export function Row(props: {
  row: MenuRow;
  icons: boolean;
  /** Its second card is open. */
  open: boolean;
  onPick: (element: HTMLElement) => void;
  onHover: (element: HTMLElement) => void;
}) {
  const { row, icons, open, onPick, onHover } = props;
  const settings = useShortcutSettings();
  const whyId = useId();
  const why = row.off || row.hint;
  const shared = {
    className: 'menu-row',
    role: roleOf(row),
    tabIndex: -1,
    'data-row': row.id,
    'aria-checked': row.checked,
    'aria-disabled': row.off === undefined ? undefined : true,
    'aria-haspopup': row.menu ? ('menu' as const) : undefined,
    'aria-expanded': row.menu ? open : undefined,
    'aria-describedby': why ? whyId : undefined,
    ...(why ? plainTip(why) : {}),
    ...(row.keys ? { 'aria-keyshortcuts': ariaKey(row.keys, settings) } : {}),
    onPointerEnter: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && onHover(event.currentTarget),
  };
  const content = (
    <>
      <RowText row={row} icons={icons} />
      {why && (
        <span id={whyId} hidden>
          {why}
        </span>
      )}
    </>
  );
  if (row.to !== undefined)
    return (
      <Link {...shared} to={row.to} onClick={(event) => onPick(event.currentTarget)}>
        {content}
      </Link>
    );
  return (
    <button {...shared} type="button" onClick={(event) => onPick(event.currentTarget)}>
      {content}
    </button>
  );
}
