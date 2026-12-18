/* The ? button in the middle pill (viewer accessibility plan): a small Help menu with the
   Guide, Keyboard shortcuts and the Show labels switch. The `?` key still opens the guide. */
import { useEffect, useId, useState } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { setLabels, useLabels, useShortcutSettings } from '../../../components/settings.js';
import { ariaKey, keyCaps } from '../../../components/shortcuts.js';
import { ShortLabel } from '../../../components/ShortLabel.js';
import { usePopup } from '../../../components/usePopup.js';
import { ShortcutsDialog } from './ShortcutsDialog.js';

/** Show labels applies to every screen with the top pills: `data-labels` on the root element. */
function useLabelsOnPage(on: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (on) root.dataset.labels = 'on';
    else delete root.dataset.labels;
    return () => {
      delete root.dataset.labels;
    };
  }, [on]);
}

/** Without `onGuide` (while the revision loads) the button is there but disabled. */
export function HelpMenu({ onGuide }: { onGuide?: (() => void) | undefined }) {
  const popup = usePopup();
  const labels = useLabels();
  const [shortcuts, setShortcuts] = useState(false);
  const menuId = useId();
  useLabelsOnPage(labels);
  return (
    <span className="help-picker">
      <button
        ref={popup.button}
        type="button"
        className="icon-btn"
        aria-label="Help"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        disabled={!onGuide}
        {...tip('Help: the guide, keyboard shortcuts and Show labels')}
        onClick={() => popup.setOpen(!popup.open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          popup.setOpen(true);
        }}
      >
        <Icon name="help" />
        <ShortLabel text="Help" />
      </button>
      {popup.open && onGuide && (
        <HelpItems
          id={menuId}
          popup={popup}
          labels={labels}
          onGuide={() => {
            // Focus goes back to the button first, so closing the guide returns there.
            popup.close();
            onGuide();
          }}
          onShortcuts={() => {
            popup.close();
            setShortcuts(true);
          }}
        />
      )}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} returnFocus={() => popup.button.current} />}
    </span>
  );
}

function HelpItems(props: {
  id: string;
  popup: ReturnType<typeof usePopup>;
  labels: boolean;
  onGuide: () => void;
  onShortcuts: () => void;
}) {
  const { popup, labels } = props;
  const settings = useShortcutSettings();
  const noteId = useId();
  const nameId = useId();
  return (
    <div
      id={props.id}
      ref={popup.menu}
      className="help-menu"
      role="menu"
      tabIndex={-1}
      aria-label="Help"
      onKeyDown={popup.onKeyDown}
    >
      <button type="button" role="menuitem" aria-keyshortcuts={ariaKey('?', settings)} onClick={props.onGuide}>
        Guide
        <span className="help-keys" aria-hidden="true">
          {keyCaps('?', settings)?.map((cap) => (
            <kbd key={cap}>{cap}</kbd>
          ))}
        </span>
      </button>
      <button type="button" role="menuitem" onClick={props.onShortcuts}>
        Keyboard shortcuts
      </button>
      <span className="help-sep" role="separator" />
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={labels}
        aria-labelledby={nameId}
        aria-describedby={noteId}
        className="help-labels"
        onClick={() => setLabels(!labels)}
      >
        <span className="help-labels-text">
          <span id={nameId} className="help-labels-name">
            Show labels
          </span>
          <span id={noteId} className="help-note">
            A name under every icon. Kept in this browser.
          </span>
        </span>
        <span className="switch" aria-hidden="true" />
      </button>
    </div>
  );
}
