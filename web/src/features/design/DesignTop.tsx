/* The top bar of a design's views: home / design / version / screen at the left, then one pill
   with the views, the view's own controls and the theme. At 760 px and under the views and the
   version move into the "⋯" menu. A direction has its name in the path, and only
   Review and Directions. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useReadOnly } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ReadOnlyPill } from '../../components/ReadOnly.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { ThemeButton } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { HelpMenu } from '../review/help/HelpMenu.js';
import { Guide, useGuide } from '../review/Guide.js';
import { DESIGN_STEPS } from './guideSteps.js';
import { useSides } from '../sides/context.js';
import type { DesignPlace } from '../sides/links.js';
import { ScreenMenu, type ScreenChoice } from '../sides/ScreenMenu.js';
import { SideToggle } from '../sides/SideToggle.js';
import { HandoffDialog } from './handoff/HandoffDialog.js';
import { DesignMore, type MoreItem } from './DesignMore.js';
import { VersionList } from './VersionList.js';
import { keyOf, viewsOf, type View } from './views.js';
import { carried, checksPath, designPath, directionsPath, screenPath, useQueryChange } from './view.js';
import { versionLabel, type NamedVersion, type Version } from './versions.js';
import type { Workspace } from './workspace.js';

const PATHS = { matrix: designPath, checks: checksPath };

const entryOf = (design: Workspace['design']) =>
  design?.screens.find((s) => s.id === design.file.entry)?.id ?? design?.screens[0]?.id;

/** Opens a view, keeping the version, skin, viewport and profile; Review on the entry screen.
    Directions opens at the screen and state on view, and what is said of a direction stays there. */
function useGo(workspace: Workspace, screen: string | undefined, state: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design } = workspace;
  return (view: View) => {
    if (view === 'directions') {
      const at = { version: undefined, direction: undefined, screen, state };
      return void navigate(directionsPath(project) + carried(params, at));
    }
    if (view !== 'review') return void navigate(PATHS[view](project) + carried(params));
    const entry = screen ?? entryOf(design);
    const to = entry ? screenPath(project, entry) : designPath(project);
    void navigate(to + carried(params, state === undefined ? {} : { state }));
  };
}

/** Choosing the head follows it; any other version stays where it is. Directions belong to the
    newest version, so an older one chosen there opens the design's Matrix at it. */
function useVersionPick(workspace: Workspace, view: View) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  return (version: Version) => {
    const chosen = version.id === workspace.answer.head.id ? undefined : version.id;
    if (view !== 'directions') return change({ version: chosen }, false);
    if (chosen) void navigate(designPath(workspace.project) + carried(params, { version: chosen }));
  };
}

/** Opens Compare in Review: this screen, else the entry screen, one version against another. */
function useCompare(workspace: Workspace, screen: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design, answer } = workspace;
  return (version: Version, against: Version) => {
    const to = screen ?? entryOf(design);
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
  view: View;
  onCompare: (version: Version, against: Version) => void;
  onHandOff: (version: NamedVersion) => void;
  /** Said instead of the version on screen: "v10 → v11". */
  text?: string | undefined;
}

/** The versions menu: under the top bar, a little left of its button, inside the window. */
const VERSIONS_WIDTH = 330;
function under(button: HTMLElement | null): CSSProperties {
  const chip = button?.getBoundingClientRect();
  const bar = button?.closest('.rv-top')?.getBoundingClientRect();
  if (!chip || !bar) return {};
  const left = Math.max(16, Math.min(chip.left - 35, window.innerWidth - VERSIONS_WIDTH - 16));
  return { left, top: bar.bottom + 4 };
}

function VersionPick({ workspace, view, onCompare, onHandOff, text }: VersionPickProps) {
  const popup = usePopup();
  const [at, setAt] = useState<CSSProperties>();
  const pick = useVersionPick(workspace, view);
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
        onClick={() => {
          setAt(under(popup.button.current));
          popup.setOpen(!popup.open);
        }}
      >
        {!older && <span className="dz-dot" aria-hidden="true" />}
        {label}
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="dz-pop is-versions"
          style={at}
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

function Tabs(props: { view: View; go: (view: View) => void; at: DesignPlace | undefined; direction: boolean }) {
  const { view, go, at, direction } = props;
  const views = viewsOf(direction);
  return (
    <div className="rv-tabs">
      {view !== 'directions' && !direction && <SideToggle place={{ side: 'design', view, at }} />}
      <div className="tab-list" role="tablist" aria-label="Views">
        {views.map(([id, name, title]) => (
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
    </div>
  );
}

/** A direction's name, and what it is. */
function DirectionName({ workspace }: { workspace: Workspace }) {
  const { direction } = workspace;
  if (!direction) return null;
  const kind = direction.state === 'open' ? 'Direction' : `${direction.state === 'used' ? 'Used' : 'Closed'} direction`;
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      <span className="crumb-direction">{direction.name}</span>
      <span className="dz-badge dz-kind">{kind}</span>
    </>
  );
}

/** Screens named by the view, with what it says of each. One screen is only named. */
export interface Choices {
  current: string;
  list: ScreenChoice[];
  onPick: (id: string) => void;
}

function Chosen({ choices }: { choices: Choices }) {
  const { current, list, onPick } = choices;
  if (list.length > 1) return <ScreenMenu screens={list} current={current} label={current} onPick={onPick} />;
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      <span className="crumb-name">{list[0]?.title}</span>
    </>
  );
}

/** The version, or a direction's name, then the screen. */
function Where(props: {
  workspace: Workspace;
  screen: string | undefined;
  screens: Choices | undefined;
  go: (view: View) => void;
  version: ReactNode;
}) {
  const { workspace, screen, screens, go, version } = props;
  const { both } = useSides();
  if (workspace.direction)
    return (
      <>
        <DirectionName workspace={workspace} />
        {screens && <Chosen choices={screens} />}
      </>
    );
  return (
    <>
      {!both && <span className="dz-badge is-ok dz-kind">Design · live</span>}
      <span className="crumb-sep dz-wide" aria-hidden="true">
        /
      </span>
      <span className="dz-wide">{version}</span>
      {screens ? <Chosen choices={screens} /> : screen !== undefined && <Screens {...{ workspace, screen, go }} />}
    </>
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
  /** Screens the view names itself, instead of the design's. */
  screens?: Choices;
  /** The view's own entries of the narrow "⋯" menu. */
  more?: MoreItem[] | undefined;
}) {
  const { workspace, view, screen, at, children, screens } = props;
  const direction = workspace.direction !== undefined;
  const state = at?.key.split('/')[1];
  const go = useGo(workspace, screens?.current ?? screen, state);
  const pick = useVersionPick(workspace, view);
  const compare = useCompare(workspace, screen);
  const readOnly = useReadOnly();
  const handoff = useHandOff(workspace);
  const guide = useGuide(false, 0, DESIGN_STEPS);
  useReviewKeys({
    ...Object.fromEntries(viewsOf(direction).map(([id]) => [keyOf(id), () => (view === id ? undefined : go(id))])),
    '?': guide.open,
  });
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
        <Where
          {...{ workspace, screen, screens, go }}
          version={
            <VersionPick
              workspace={workspace}
              view={view}
              onCompare={compare}
              onHandOff={handoff.open}
              text={props.versionText}
            />
          }
        />
        {view !== 'directions' && !direction && <SideToggle narrow place={{ side: 'design', view, at }} />}
        <DesignMore
          workspace={workspace}
          view={view}
          onView={go}
          onVersion={pick}
          onCompare={compare}
          onHandOff={handoff.open}
          items={[...(props.more ?? []), { label: 'Guide', onClick: guide.open }]}
        />
      </nav>
      <div className="rv-bar">
        <Tabs view={view} go={go} at={at} direction={direction} />
        {children ?? (readOnly ? <ReadOnlyPill /> : null)}
        <div className="rv-end">
          <ThemeButton />
          <HelpMenu onGuide={guide.open} />
        </div>
      </div>
      {handoff.dialog}
      <Guide guide={guide} screen={view === 'matrix' ? 'matrix' : 'review'} />
    </header>
  );
}
