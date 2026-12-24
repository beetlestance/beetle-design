/* The screen picker in the path, for either side: every screen of the project, those the side on
   view lacks named as such, and the way back to Matrix. */
import { useState } from 'react';
import { Icon } from '../../components/Icon.js';
import { usePopup } from '../../components/usePopup.js';

export interface ScreenChoice {
  id: string;
  title: string;
  /** Said beside it when the side on view does not have it. */
  absent?: string | undefined;
}

/** Under its button, moved left as far as the window needs. */
const MENU_WIDTH = 260;
const leftOf = (button: HTMLElement | null) =>
  Math.max(16, Math.min(button?.getBoundingClientRect().left ?? 16, window.innerWidth - MENU_WIDTH - 16));

export function ScreenMenu(props: {
  screens: ScreenChoice[];
  current: string | undefined;
  /** What the path says when `current` is not among them. */
  label: string;
  onPick: (id: string) => void;
  onAll?: (() => void) | undefined;
}) {
  const { screens, current, onPick, onAll } = props;
  const popup = usePopup();
  const [left, setLeft] = useState(16);
  const title = screens.find((s) => s.id === current)?.title ?? props.label;
  const choose = (act: () => void) => () => {
    popup.close();
    act();
  };
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      <span className="dz-pickwrap">
        <button
          ref={popup.button}
          type="button"
          className="dz-pick is-screen"
          aria-haspopup="menu"
          aria-expanded={popup.open}
          aria-label={`Screen ${title}`}
          onClick={() => {
            setLeft(leftOf(popup.button.current));
            popup.setOpen(!popup.open);
          }}
        >
          <span>{title}</span>
          <Icon name="down" />
        </button>
        {popup.open && (
          <div
            ref={popup.menu}
            className="dz-pop is-screens"
            style={{ left }}
            role="menu"
            tabIndex={-1}
            aria-label="Screens"
            onKeyDown={popup.onKeyDown}
          >
            <p className="dz-menu-head" aria-hidden="true">
              Screens
            </p>
            {screens.map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitemradio"
                aria-checked={s.id === current}
                onClick={choose(() => s.id !== current && onPick(s.id))}
              >
                {s.title}
                {s.absent && <span className="sd-absent">{s.absent}</span>}
              </button>
            ))}
            {onAll && (
              <>
                <span className="more-sep" role="separator" />
                <button type="button" role="menuitem" onClick={choose(onAll)}>
                  All screens (Matrix)
                </button>
              </>
            )}
          </div>
        )}
      </span>
    </>
  );
}
