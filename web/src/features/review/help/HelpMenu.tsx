/* The ? button in the middle pill (viewer accessibility plan): a small Help menu with the
   Guide, Keyboard shortcuts and the Show labels switch. The `?` key still opens the guide. */
import { useEffect, useState } from 'react';
import { Icon } from '../../../components/Icon.js';
import { labelsOpening } from '../../../components/motion.js';
import { setLabels, useLabels } from '../../../components/settings.js';
import { ShortLabel } from '../../../components/ShortLabel.js';
import { MenuButton, type MenuEntry } from '../../../components/Menu.js';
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

export const LABELS_HINT = 'A name under every icon. Kept in this browser.';

/** Without `onGuide` (while the revision loads) the button is there but disabled. */
export function HelpMenu({ onGuide }: { onGuide?: (() => void) | undefined }) {
  const labels = useLabels();
  const [shortcuts, setShortcuts] = useState<HTMLButtonElement>();
  useLabelsOnPage(labels);
  const entries: MenuEntry[] = [
    { id: 'guide', name: 'Guide', onPick: () => onGuide?.() },
    { id: 'keys', name: 'Keyboard shortcuts', onPick: setShortcuts },
    {
      id: 'labels',
      name: 'Show labels',
      hint: LABELS_HINT,
      checked: labels,
      toggle: true,
      stays: true,
      onPick: () => {
        if (!labels) labelsOpening();
        setLabels(!labels);
      },
    },
  ];
  return (
    <span className="help-picker">
      <MenuButton
        className="icon-btn"
        aria-label="Help"
        disabled={!onGuide}
        hover="Help: the guide, keyboard shortcuts and Show labels"
        menu={{ heading: '', label: 'Help', entries }}
      >
        <Icon name="help" />
        <ShortLabel text="Help" />
      </MenuButton>
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(undefined)} returnFocus={() => shortcuts} />}
    </span>
  );
}
