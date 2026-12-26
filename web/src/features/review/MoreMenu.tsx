/* The narrow layout's top bar (760 px and under): one "⋯" button at the end of the path, opening a
   menu with what the wide layout keeps in separate pills: the project and revision, Compare with,
   the screens, the theme, the Guide, Keyboard shortcuts and the Show labels switch. */
import { useState } from 'react';
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { choiceRows } from '../../components/PanelChoice.js';
import { setLabels, useLabels } from '../../components/settings.js';
import { chooseTheme, THEMES, useTheme, type Theme } from '../../components/Theme.js';
import { useBeforeLabel, useCompareEntries } from './compare/ComparePicker.js';
import { LABELS_HINT } from './help/HelpMenu.js';
import { ShortcutsDialog } from './help/ShortcutsDialog.js';
import type { ReviewModel } from './model.js';
import { SCREENS, useScreen, type Screen } from './ScreenTabs.js';
import { useImplementationEntries } from './VersionPicker.js';

interface Props {
  project: string;
  model?: ReviewModel | undefined;
  /** Without it (the revision loading) the Guide item is disabled, as Help is. */
  onGuide?: (() => void) | undefined;
}

/** The screens, the theme, help and Show labels. */
function useRest(onGuide: Props['onGuide'], onShortcuts: (button: HTMLButtonElement) => void): MenuEntry[] {
  const [screen, go] = useScreen();
  const theme = useTheme();
  const labels = useLabels();
  const screens: MenuEntry[] = SCREENS.map(([id, name], i) => ({
    id,
    name,
    keys: String(i + 1),
    checked: screen === id,
    onPick: () => {
      if (screen !== id) go(id as Screen);
    },
  }));
  const themes = choiceRows({ value: theme, choices: THEMES, onPick: (id) => chooseTheme(id as Theme) });
  return [
    { id: 'screens', name: 'Screens', menu: { heading: 'Screens', entries: screens } },
    { id: 'theme', name: 'Theme', menu: { heading: 'Theme', entries: themes } },
    'line',
    { id: 'guide', name: 'Guide', keys: '?', off: onGuide ? undefined : '', onPick: () => onGuide?.() },
    { id: 'keys', name: 'Keyboard shortcuts', onPick: onShortcuts },
    'line',
    {
      id: 'labels',
      name: 'Show labels',
      hint: LABELS_HINT,
      checked: labels,
      toggle: true,
      stays: true,
      onPick: () => setLabels(!labels),
    },
  ];
}

function More({ heading, entries }: { heading: string; entries: MenuEntry[] }) {
  const label = 'More: project, screens, theme and help';
  return (
    <MenuButton
      className="icon-btn more-btn"
      aria-label={label}
      hover={label}
      menu={{ heading, label: 'More', entries }}
    >
      <Icon name="more" />
    </MenuButton>
  );
}

/** With a revision loaded: its versions and Compare with, before the rest. */
function ModelMore({ model, project, rest }: { model: ReviewModel; project: string; rest: MenuEntry[] }) {
  const { link, earlier } = useBeforeLabel(project, model);
  const versions = useImplementationEntries(model, project);
  const compare = useCompareEntries(project, model);
  const entries: MenuEntry[] = [
    {
      id: 'versions',
      name: 'Implementation versions',
      menu: { heading: 'Implementation versions', entries: versions },
    },
  ];
  // The versions' own item compares with the one before; this is for any other, and to stop.
  if (link.before !== undefined || earlier.earlier.length > 1)
    entries.push({ id: 'compare', name: 'Compare with', menu: { heading: 'Compare with', entries: compare } });
  entries.push('line', ...rest);
  return <More heading={model.project.name} entries={entries} />;
}

export function MoreMenu({ project, model, onGuide }: Props) {
  const [shortcuts, setShortcuts] = useState<HTMLButtonElement>();
  const rest = useRest(onGuide, setShortcuts);
  return (
    <span className="more-picker">
      {model ? <ModelMore model={model} project={project} rest={rest} /> : <More heading={project} entries={rest} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(undefined)} returnFocus={() => shortcuts} />}
    </span>
  );
}
