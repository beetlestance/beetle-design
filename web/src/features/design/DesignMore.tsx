/* The narrow layout's "⋯" menu: the versions, the views and the theme. */
import { tip } from '../../components/HoverLabel.js';
import { chooseTheme, useTheme, type Theme } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { VersionList } from './VersionList.js';
import { viewsOf, type View } from './views.js';
import { versionLabel, type NamedVersion, type Version } from './versions.js';
import type { Workspace } from './workspace.js';

const THEMES: [Theme, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
];

function ThemeRow() {
  const theme = useTheme();
  return (
    <div className="more-row" role="group" aria-label="Theme">
      <span aria-hidden="true">Theme</span>
      <span className="more-seg">
        {THEMES.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="menuitemradio"
            aria-checked={theme === id}
            onClick={() => chooseTheme(id)}
          >
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}

export interface MoreItem {
  label: string;
  onClick: () => void;
}

function Items({ items, onDone }: { items: MoreItem[]; onDone: () => void }) {
  return items.map((item) => (
    <button
      key={item.label}
      type="button"
      role="menuitem"
      onClick={() => {
        onDone();
        item.onClick();
      }}
    >
      {item.label}
    </button>
  ));
}

function MoreVersions(props: Parameters<typeof DesignMore>[0] & { onDone: () => void }) {
  const { workspace, onVersion, onCompare, onHandOff, onDone } = props;
  const { answer, version } = workspace;
  return (
    <>
      <div className="more-sep" role="separator" />
      <VersionList
        answer={answer}
        shown={version}
        onPick={(v) => {
          onVersion(v);
          onDone();
        }}
        onCompare={(v, against) => {
          onDone();
          onCompare(v, against);
        }}
        onHandOff={(v) => {
          onDone();
          onHandOff(v);
        }}
      />
    </>
  );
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
  const { workspace, view, onView, items = [] } = props;
  const { direction } = workspace;
  // A direction, and the screen of them, have no versions to choose from.
  const versioned = direction === undefined && view !== 'directions';
  const popup = usePopup();
  const { answer, version } = workspace;
  return (
    <span className="more-picker">
      <button
        ref={popup.button}
        type="button"
        className="icon-btn more-btn"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-label={versioned ? 'More: versions, views and theme' : 'More: views and theme'}
        {...tip('More')}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
          <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="more-menu"
          role="menu"
          tabIndex={-1}
          aria-label="More"
          onKeyDown={popup.onKeyDown}
        >
          <p className="more-proj">
            <b>{answer.project.name}</b> <span>· {direction?.name ?? versionLabel(answer.versions, version)}</span>
          </p>
          <p className="more-head" aria-hidden="true">
            Views
          </p>
          {viewsOf(direction !== undefined).map(([id, name]) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={view === id} onClick={() => onView(id)}>
              {name}
            </button>
          ))}
          <Items items={items} onDone={popup.close} />
          {versioned && <MoreVersions {...props} onDone={popup.close} />}
          <div className="more-sep" role="separator" />
          <ThemeRow />
        </div>
      )}
    </span>
  );
}
