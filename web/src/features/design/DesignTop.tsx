/* The top row of a design's views: home / design / version / screen at the left, the four views
   and the theme in the middle, and at the right the view's own controls. At 760 px and under the
   middle pill and the version move into the "⋯" menu. */
import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useReadOnly } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ReadOnlyPill } from '../../components/ReadOnly.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { ThemeButton } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { DesignMore } from './DesignMore.js';
import { VersionList } from './VersionList.js';
import { VIEWS, type View } from './views.js';
import { carried, coveragePath, designPath, findingsPath, screenPath, useQueryChange } from './view.js';
import { versionLabel, type Version } from './versions.js';
import type { Workspace } from './workspace.js';

const PATHS = { matrix: designPath, findings: findingsPath, coverage: coveragePath };

/** Opens a view, keeping the version, skin, viewport and profile; Review on the entry screen. */
function useGo(workspace: Workspace, screen: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design } = workspace;
  return (view: View) => {
    const entry = screen ?? design?.screens.find((s) => s.id === design.file.entry)?.id ?? design?.screens[0]?.id;
    const review = entry ? screenPath(project, entry) : designPath(project);
    const to = view === 'review' ? review : PATHS[view](project);
    void navigate(to + carried(params));
  };
}

/** Choosing the head follows it; any other version stays where it is. */
function useVersionPick(workspace: Workspace) {
  const [, change] = useQueryChange();
  return (version: Version) =>
    change({ version: version.id === workspace.answer.head.id ? undefined : version.id }, false);
}

/** Opens Compare in Review: this screen, else the entry screen, one version against another. */
function useCompare(workspace: Workspace, screen: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design, answer } = workspace;
  return (version: Version, against: Version) => {
    const to = screen ?? design?.screens.find((s) => s.id === design.file.entry)?.id ?? design?.screens[0]?.id;
    if (!to) return;
    const next = { version: version.id === answer.head.id ? undefined : version.id, against: against.id };
    void navigate(screenPath(project, to) + carried(params, next));
  };
}

interface VersionPickProps {
  workspace: Workspace;
  onCompare: (version: Version, against: Version) => void;
  /** Said instead of the version on screen: "v10 → v11". */
  text?: string | undefined;
}

function VersionPick({ workspace, onCompare, text }: VersionPickProps) {
  const popup = usePopup();
  const pick = useVersionPick(workspace);
  const { answer, version, older } = workspace;
  const label = text ?? versionLabel(answer.versions, version);
  return (
    <span className="dz-pickwrap">
      <button
        ref={popup.button}
        type="button"
        className="dz-pick"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-label={`Version ${label}${older ? ', read only' : ''}`}
        onClick={() => popup.setOpen(!popup.open)}
      >
        {!older && <span className="dz-dot" aria-hidden="true" />}
        {label}
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="dz-pop"
          role="menu"
          tabIndex={-1}
          aria-label="Versions"
          onKeyDown={popup.onKeyDown}
        >
          <VersionList
            answer={answer}
            shown={version}
            onPick={(v) => {
              pick(v);
              popup.close();
            }}
            onCompare={(v, against) => {
              popup.close();
              onCompare(v, against);
            }}
          />
        </div>
      )}
    </span>
  );
}

function ScreenPick({ workspace, screen }: { workspace: Workspace; screen: string }) {
  const popup = usePopup();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const go = useGo(workspace, screen);
  const screens = workspace.design?.screens ?? [];
  const current = screens.find((s) => s.id === screen);
  const open = (id: string) => {
    popup.close();
    if (id !== screen) void navigate(screenPath(workspace.project, id) + carried(params));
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
          aria-label={`Screen ${current?.title ?? screen}`}
          onClick={() => popup.setOpen(!popup.open)}
        >
          <span>{current?.title ?? screen}</span>
          <Icon name="down" />
        </button>
        {popup.open && (
          <div
            ref={popup.menu}
            className="dz-pop is-screens"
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
                aria-checked={s.id === screen}
                onClick={() => open(s.id)}
              >
                {s.title}
              </button>
            ))}
            <span className="more-sep" role="separator" />
            <button type="button" role="menuitem" onClick={() => go('matrix')}>
              All screens (Matrix)
            </button>
          </div>
        )}
      </span>
    </>
  );
}

function Tabs({ view, go }: { view: View; go: (view: View) => void }) {
  return (
    <div className="rv-tabs">
      <div className="tab-list" role="tablist" aria-label="Views">
        {VIEWS.map(([id, name, title]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            aria-controls="design-main"
            className="tab"
            {...tip(title)}
            onClick={() => view !== id && go(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <span className="vsep" aria-hidden="true" />
      <ThemeButton />
    </div>
  );
}

export function DesignTop(props: {
  workspace: Workspace;
  view: View;
  /** The screen under review. */
  screen?: string;
  /** The view's controls at the top right. */
  children?: ReactNode;
  /** The version's label while comparing. */
  versionText?: string;
}) {
  const { workspace, view, screen, children } = props;
  const go = useGo(workspace, screen);
  const pick = useVersionPick(workspace);
  const compare = useCompare(workspace, screen);
  const readOnly = useReadOnly();
  useReviewKeys(Object.fromEntries(VIEWS.map(([id], i) => [String(i + 1), () => (view === id ? undefined : go(id))])));
  return (
    <header className="rv-top">
      <nav className="rv-path" aria-label="Path">
        <Link to="/" className="crumb-home" aria-label="All projects" {...tip('All projects')}>
          <Icon name="home" />
          <ShortLabel text="Projects" />
        </Link>
        <span className="crumb-sep" aria-hidden="true">
          /
        </span>
        <span className="crumb-project">{workspace.answer.project.name}</span>
        <span className="dz-badge is-ok dz-kind">Design · live</span>
        <span className="crumb-sep dz-wide" aria-hidden="true">
          /
        </span>
        <span className="dz-wide">
          <VersionPick workspace={workspace} onCompare={compare} text={props.versionText} />
        </span>
        {screen !== undefined && <ScreenPick workspace={workspace} screen={screen} />}
        <DesignMore workspace={workspace} view={view} onView={go} onVersion={pick} onCompare={compare} />
      </nav>
      <Tabs view={view} go={go} />
      {children ?? (readOnly ? <ReadOnlyPill /> : null)}
    </header>
  );
}
