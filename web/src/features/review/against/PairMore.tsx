/* Compare's "⋯" for an Admin, on a wide window (a narrow one has the item in the path's "⋯"). */
import { useId } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { usePopup } from '../../../components/usePopup.js';
import { MoreIcon } from '../MoreMenu.js';

export interface MoreItem {
  label: string;
  onPick: () => void;
}

export function PairMore({ item }: { item: MoreItem }) {
  const popup = usePopup();
  const menuId = useId();
  return (
    <span className="sd-more">
      <button
        ref={popup.button}
        type="button"
        className="icon-btn"
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        {...tip('More')}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <MoreIcon />
      </button>
      {popup.open && (
        <div
          id={menuId}
          ref={popup.menu}
          className="more-menu"
          role="menu"
          tabIndex={-1}
          aria-label="More"
          onKeyDown={(event) => {
            // ← and → are Previous and Next on the screen behind, and stay out of an open menu.
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              event.stopPropagation();
            } else popup.onKeyDown(event);
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              popup.close();
              item.onPick();
            }}
          >
            {item.label}
          </button>
        </div>
      )}
    </span>
  );
}
