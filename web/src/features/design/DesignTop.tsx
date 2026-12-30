/* The top bar of a design's views: home / design / version / screen at the left, then one pill
   with the views, the view's own controls and the theme. */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ProjectName } from '../../components/ProjectName.js';
import { MenuButton } from '../../components/Menu.js';
import { snap } from '../../components/motion.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { Guide, useGuide } from '../review/Guide.js';
import { DESIGN_STEPS } from './guideSteps.js';
import { useSides } from '../sides/context.js';
import type { DesignPlace } from '../sides/links.js';
import { ScreenMenu, type ScreenChoice } from '../sides/ScreenMenu.js';
import { ViewBar } from '../sides/ViewBar.js';
import { HandoffDialog } from './handoff/HandoffDialog.js';
import { useVersionEntries } from './versionMenu.js';
import { AgainstPick } from './AgainstPick.js';
import { titleOf } from './model.js';
import { keyOf, VIEWS, type View } from './views.js';
import { carried, checksPath, designPath, screenPath, useQueryChange } from './view.js';
import { inAddress, versionLabel, type NamedVersion, type Version } from './versions.js';
import type { Workspace } from './workspace.js';

const PATHS = { matrix: designPath, checks: checksPath };

const entryOf = (design: Workspace['design']) =>
  design?.screens.find((s) => s.id === design.file.entry)?.id ?? design?.screens[0]?.id;

/** Opens a view, keeping the version, skin, viewport and profile; Review on the entry screen. */
function useGo(workspace: Workspace, screen: string | undefined, state: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design } = workspace;
  return (view: View) => {
    if (view !== 'review') return void navigate(PATHS[view](project) + carried(params));
    const entry = screen ?? entryOf(design);
    const to = entry ? screenPath(project, entry) : designPath(project);
    void navigate(to + carried(params, state === undefined ? {} : { state }));
  };
}

/** Choosing the draft follows the head, and the newest named version the newest one named; any other
    stays where it is. Variants are held against the head, so choosing one leaves them. */
function useVersionPick(workspace: Workspace) {
  const [, change] = useQueryChange();
  return (version: Version) => {
    const chosen = inAddress(workspace.answer, version);
    // Drawing a whole design holds the page up, and a menu caught fading by it would flash back.
    snap();
    change({ version: chosen, compare: undefined, direction: undefined, one: undefined }, false);
  };
}

/** Opens Compare in Review: this screen, else the entry screen, one version against another. The
    component or Stylesheet page over it stays. */
function useCompare(workspace: Workspace, screen: string | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design, answer } = workspace;
  return (version: Version, against: Version) => {
    const to = screen ?? entryOf(design);
    if (!to) return;
    const over = { component: params.get('component') ?? undefined, style: params.get('style') ?? undefined };
    const next = { ...over, version: inAddress(answer, version), against: against.id };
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
}

function VersionPick({ workspace, onCompare, onHandOff }: VersionPickProps) {
  const pick = useVersionPick(workspace);
  const { answer, version, older } = workspace;
  const label = versionLabel(answer.versions, version);
  const entries = useVersionEntries(answer, version, { onPick: pick, onCompare, onHandOff });
  return (
    <span className="dz-pickwrap">
      <MenuButton
        className="dz-pick"
        aria-label={`Version ${label}${older ? ', read only' : ''}`}
        menu={{ label: 'Design versions', entries }}
      >
        {label}
        <Icon name="down" />
      </MenuButton>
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

/** Screens named by the view, with what it says of each. One screen is only named. */
export interface Choices {
  /** What the menu lists; screens, unless said. */
  heading?: string;
  current: string;
  /** The screen Review returns to, where `current` names no screen. */
  under?: string;
  /** Shown on the menu's button; `current`, unless said. */
  label?: string;
  list: ScreenChoice[];
  onPick: (id: string) => void;
}

function Chosen({ choices }: { choices: Choices }) {
  const { current, label = current, list, onPick, heading } = choices;
  if (list.length > 1) return <ScreenMenu {...{ current, onPick, heading }} screens={list} label={label} />;
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      <span className="crumb-name">{list.find((c) => c.id === current)?.title ?? titleOf(current)}</span>
    </>
  );
}

/** The version, then the screen. */
function Where(props: {
  workspace: Workspace;
  screen: string | undefined;
  screens: Choices | undefined;
  go: (view: View) => void;
  version: ReactNode;
}) {
  const { workspace, screen, screens, go, version } = props;
  return (
    <>
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      {version}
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
  /** Review's comments and findings, or a view's own control in their place. */
  children?: ReactNode;
  /** The earlier version the one shown is compared with. */
  against?: string;
  /** Screens the view names itself, instead of the design's. */
  screens?: Choices;
}) {
  const { workspace, view, screen, at, children, screens, against } = props;
  const state = at?.key.split('/')[1];
  const go = useGo(workspace, screen ?? screens?.under ?? screens?.current, state);
  const compare = useCompare(workspace, screen);
  const handoff = useHandOff(workspace);
  const guide = useGuide(false, 0, DESIGN_STEPS);
  useReviewKeys({
    ...Object.fromEntries(VIEWS.map(([id]) => [keyOf(id), () => (view === id ? undefined : go(id))])),
    '?': guide.open,
  });
  return (
    <header className="rv-top">
      <nav className="rv-path" aria-label="Path">
        <Link to="/" className="crumb-home" aria-label="All projects" {...tip('All projects')}>
          <Icon name="home" />
        </Link>
        <span className="crumb-sep" aria-hidden="true">
          /
        </span>
        <ProjectName project={workspace.project} name={workspace.answer.project.name} />
        <Where
          {...{ workspace, screen, screens, go }}
          version={
            <>
              <VersionPick workspace={workspace} onCompare={compare} onHandOff={handoff.open} />
              {against !== undefined && <AgainstPick workspace={workspace} against={against} />}
            </>
          }
        />
      </nav>
      <ViewBar
        place={{ side: 'design', view, at }}
        views={VIEWS}
        view={view}
        onView={go}
        main="design-main"
        onGuide={guide.open}
        talk={children}
      />
      {handoff.dialog}
      <Guide guide={guide} screen={view === 'matrix' ? 'matrix' : 'review'} />
    </header>
  );
}
