/* A menu button in a caption: its menu opens under it, inside the window and above the dock. */
import { useState, type ReactNode } from 'react';
import { Icon } from '../../../components/Icon.js';
import { usePopup } from '../../../components/usePopup.js';

const GAP = 6;
const EDGE = 16;

function under(button: HTMLElement | null, wanted: number) {
  const width = Math.min(wanted, window.innerWidth - 2 * EDGE);
  const at = button?.getBoundingClientRect();
  const left = Math.max(EDGE, Math.min(at?.left ?? EDGE, window.innerWidth - width - EDGE));
  const top = (at?.bottom ?? 0) + GAP;
  // The dock is drawn over the stage this menu is in, so the menu ends where the dock starts.
  const floor = document.querySelector('.rv-dock')?.getBoundingClientRect().top ?? window.innerHeight;
  return { left, top, width, maxHeight: floor - top - GAP };
}

export function PopPick(props: {
  className?: string;
  /** One line each, the chosen one ticked; without it the rows draw themselves. */
  plain?: boolean;
  name: string;
  menu: string;
  width: number;
  label: ReactNode;
  children: (close: () => void) => ReactNode;
  onOpen?: () => void;
}) {
  const { className = '', plain = false, name, menu, width, label, children, onOpen } = props;
  const popup = usePopup();
  const [place, setPlace] = useState(() => under(null, width));
  return (
    <span className={`dz-pickwrap ${className}`}>
      <button
        ref={popup.button}
        type="button"
        className="dz-pick"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-label={name}
        onClick={() => {
          setPlace(under(popup.button.current, width));
          onOpen?.();
          popup.setOpen(!popup.open);
        }}
      >
        {label}
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className={plain ? 'dz-pop is-screens' : 'dz-pop'}
          style={place}
          role="menu"
          tabIndex={-1}
          aria-label={menu}
          onKeyDown={(event) => {
            // ← and → are Previous and Next on the screen behind, and stay out of an open menu.
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              event.stopPropagation();
            } else popup.onKeyDown(event);
          }}
        >
          <p className="dz-menu-head" aria-hidden="true">
            {menu}
          </p>
          {children(() => popup.close())}
        </div>
      )}
    </span>
  );
}
