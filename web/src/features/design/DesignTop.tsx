/* The top row of a design's views: home / design / version / screen at the left, the four views
   and the theme in the middle, and at the right the view's own controls. At 760 px and under the
   middle pill and the version move into the "⋯" menu. */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useReadOnly } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ReadOnlyPill } from '../../components/ReadOnly.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { ThemeButton } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useSides } from '../sides/context.js';
import type { DesignPlace } from '../sides/links.js';
import { ScreenMenu } from '../sides/ScreenMenu.js';
import { SideToggle } from '../sides/SideToggle.js';
import { HandoffDialog } from './handoff/HandoffDialog.js';
import { DesignMore } from './DesignMore.js';
import { VersionList } from './VersionList.js';
import { VIEWS, type View } from './views.js';
import { carried, coveragePath, designPath, findingsPath, screenPath, useQueryChange } from './view.js';
import { versionLabel, type NamedVersion, type Version } from './versions.js';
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

/** The Hand off dialog of a version; closing it goes back to the menu button it came from. */
function useHandOff({ answer }: Workspace) {
  const [asked, setAsked] = useState<{ version: NamedVersion; from: Element | null }>();
  const open = (version: NamedVersion) => setAsked({ version, from: document.activeElement });
  const dialog = asked && (
    <HandoffDialog
      project={answer.project}
      version={asked.version}
      onClose={() => setAsked(undefined)}
      returnFocus={() => (asked.from instanceof HTMLElement ? asked.from : null)}
    />
  );
  return { open, dialog };
}

interface VersionPickProps {
  workspace: Workspace;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
  /** Said instead of the version on screen: "v10 → v11". */
  text?: string | undefined;
}

function VersionPick({ workspace, onCompare, onHandOff, text }: VersionPickProps) {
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
            onHandOff={(v) => {
              popup.close();
              onHandOff(v);
            }}
          />
        </div>
      )}
    </span>
  );
}

/** The design's screens, then those only the implementation has. */
function Screens({ workspace, screen, go }: { workspace: Workspace; screen: string; go: (view: View) => void }) {
  const sides = useSides();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const own = workspace.design?.screens ?? [];
  const others = sides.pairing?.groups.filter((g) => !g.designed) ?? [];
  const open = (id: string) => {
    const first = others.find((g) => g.id === id)?.units[0];
    void navigate(screenPath(workspace.project, id) + carried(params, first ? { case: first.key } : {}));
  };
  return (
    <ScreenMenu
      screens={[
        ...own.map((s) => ({ id: s.id, title: s.title })),
        ...others.map((g) => ({ id: g.id, title: g.title, absent: 'not in the design' })),
      ]}
      current={screen}
      label={screen}
      onPick={open}
      onAll={() => go('matrix')}
    />
  );
}

function Tabs({ view, go, at }: { view: View; go: (view: View) => void; at: DesignPlace | undefined }) {
  return (
    <div className="rv-tabs">
      <SideToggle place={{ side: 'design', view, at }} />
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
  /** The state, or the case the design does not have, on view: where the other side opens. */
  at?: DesignPlace;
  /** The view's controls at the top right. */
  children?: ReactNode;
  /** The version's label while comparing. */
  versionText?: string;
}) {
  const { workspace, view, screen, at, children } = props;
  const { both } = useSides();
  const go = useGo(workspace, screen);
  const pick = useVersionPick(workspace);
  const compare = useCompare(workspace, screen);
  const readOnly = useReadOnly();
  const handoff = useHandOff(workspace);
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
        {!both && <span className="dz-badge is-ok dz-kind">Design · live</span>}
        <span className="crumb-sep dz-wide" aria-hidden="true">
          /
        </span>
        <span className="dz-wide">
          <VersionPick workspace={workspace} onCompare={compare} onHandOff={handoff.open} text={props.versionText} />
        </span>
        {screen !== undefined && <Screens workspace={workspace} screen={screen} go={go} />}
        <SideToggle narrow place={{ side: 'design', view, at }} />
        <DesignMore
          workspace={workspace}
          view={view}
          onView={go}
          onVersion={pick}
          onCompare={compare}
          onHandOff={handoff.open}
        />
      </nav>
      <Tabs view={view} go={go} at={at} />
      {children ?? (readOnly ? <ReadOnlyPill /> : null)}
      {handoff.dialog}
    </header>
  );
}
