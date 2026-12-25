/* Beside the sizes: the screen as picked, or under a condition. */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { usePopup } from '../../../components/usePopup.js';
import { useQueryChange } from '../view.js';
import type { ConditionId } from '../breaking/findings.js';
import { conditionChoices } from './link.js';
import type { Design } from '../model.js';

const MENU = 200;

export function ConditionMenu(props: { design: Design; picked: number; condition: ConditionId | undefined }) {
  const { design, picked, condition } = props;
  const [, change] = useQueryChange();
  const popup = usePopup();
  // The bar scrolls and moves, so the menu is placed on the page, above its button.
  const [at, setAt] = useState({ left: 0, bottom: 0 });
  const toggle = () => {
    const box = popup.button.current?.getBoundingClientRect();
    if (box)
      setAt({
        left: Math.max(8, Math.min(window.innerWidth - MENU - 8, box.left - MENU / 2)),
        bottom: window.innerHeight - box.top + 12,
      });
    popup.setOpen(!popup.open);
  };
  const choices = [{ id: undefined, label: `As picked, ${picked} px` }, ...conditionChoices(design)];
  return (
    <>
      <button
        ref={popup.button}
        type="button"
        className="icon-btn bk-condbtn"
        aria-label="Look at it"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        {...tip('Look at it another way')}
        onClick={toggle}
      >
        <Icon name="down" />
      </button>
      {popup.open &&
        createPortal(
          <div
            ref={popup.menu}
            className="bk-menu bk-condmenu"
            style={at}
            role="menu"
            tabIndex={-1}
            aria-label="Look at it"
            onKeyDown={popup.onKeyDown}
          >
            <p aria-hidden="true">Look at it</p>
            {choices.map((c) => (
              <button
                key={c.id ?? 'picked'}
                type="button"
                role="menuitemradio"
                aria-checked={c.id === condition}
                onClick={() => {
                  change({ at: c.id });
                  popup.close();
                }}
              >
                <b>{c.label}</b>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
