/* The narrow layout's "⋯" menu: the versions, the views and the theme. */
import { tip } from '../../components/HoverLabel.js';
import { chooseTheme, useTheme, type Theme } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { VersionList } from './VersionList.js';
import { VIEWS, type View } from './views.js';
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

export function DesignMore(props: {
  workspace: Workspace;
  view: View;
  onView: (view: View) => void;
  onVersion: (version: Version) => void;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
}) {
  const { workspace, view, onView, onVersion, onCompare, onHandOff } = props;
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
        aria-label="More: versions, views and theme"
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
            <b>{answer.project.name}</b> <span>· {versionLabel(answer.versions, version)}</span>
          </p>
          <p className="more-head" aria-hidden="true">
            Views
          </p>
          {VIEWS.map(([id, name]) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={view === id} onClick={() => onView(id)}>
              {name}
            </button>
          ))}
          <div className="more-sep" role="separator" />
          <VersionList
            answer={answer}
            shown={version}
            onPick={(v) => {
              onVersion(v);
              popup.close();
            }}
            onCompare={(v, against) => {
              popup.close();
              onCompare(v, against);
            }}
            onHandOff={(v) => {
              popup.close();
              onHandOff(v);
            }}
          />
          <div className="more-sep" role="separator" />
          <ThemeRow />
        </div>
      )}
    </span>
  );
}
