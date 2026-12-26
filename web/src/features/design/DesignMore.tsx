/* The narrow layout's "⋯" menu: the views, the versions and the theme. */
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { choiceRows } from '../../components/PanelChoice.js';
import { chooseTheme, THEMES, useTheme, type Theme } from '../../components/Theme.js';
import { useVersionEntries } from './versionMenu.js';
import { viewsOf, type View } from './views.js';
import { versionLabel, type NamedVersion, type Version } from './versions.js';
import type { Workspace } from './workspace.js';

export interface MoreItem {
  label: string;
  onClick: () => void;
}

export function DesignMore(props: {
  workspace: Workspace;
  view: View;
  onView: (view: View) => void;
  onVersion: (version: Version) => void;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
  items?: MoreItem[] | undefined;
}) {
  const { workspace, view, onView, onVersion, onCompare, onHandOff, items = [] } = props;
  const { answer, version, direction } = workspace;
  // A direction has no versions to choose from.
  const versioned = direction === undefined;
  const theme = useTheme();
  const versions = useVersionEntries(answer, version, { onPick: onVersion, onCompare, onHandOff });
  const views = viewsOf(!versioned).map(([id, label]) => ({ id, label }));
  const entries: MenuEntry[] = [
    {
      id: 'views',
      name: 'Views',
      menu: {
        heading: 'Views',
        entries: choiceRows({ value: view, choices: views, onPick: (id) => onView(id as View) }),
      },
    },
    ...items.map((item) => ({ id: ` ${item.label}`, name: item.label, onPick: item.onClick })),
    'line',
  ];
  if (versioned)
    entries.push({ id: 'versions', name: 'Design versions', menu: { heading: 'Design versions', entries: versions } });
  entries.push({
    id: 'theme',
    name: 'Theme',
    menu: {
      heading: 'Theme',
      entries: choiceRows({ value: theme, choices: THEMES, onPick: (id) => chooseTheme(id as Theme) }),
    },
  });
  const label = versioned ? 'More: versions, views and theme' : 'More: views and theme';
  const heading = `${answer.project.name} · ${direction?.name ?? versionLabel(answer.versions, version)}`;
  return (
    <span className="more-picker">
      <MenuButton
        className="icon-btn more-btn"
        aria-label={label}
        hover="More"
        menu={{ heading, label: 'More', entries }}
      >
        <Icon name="more" />
      </MenuButton>
    </span>
  );
}
