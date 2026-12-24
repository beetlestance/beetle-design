/* Review of one screen: its states at the left, the live page with its comment pins and findings, comments and
   decisions, and the dock's skin, viewport, profile and Run. In Run the page is live and the chosen
   state follows what it opens. */
import { useState, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon } from '../../components/Icon.js';
import { Segment, Sep } from '../../components/Segment.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { ChecksPanel } from './ChecksPanel.js';
import { DesignComments } from './DesignComments.js';
import { DesignCompare } from './DesignCompare.js';
import { ChangesChoice, DesignComposer } from './DesignComposer.js';
import { DesignDock } from './DesignDock.js';
import { DesignTop } from './DesignTop.js';
import { ReviewActions } from './ReviewActions.js';
import { ReviewStage } from './ReviewStage.js';
import { useCheckHere, type CheckedHere } from './useChecks.js';
import { StatesRail } from './StatesRail.js';
import { NotInDesign } from './NotInDesign.js';
import { NoScreen } from './NoScreen.js';
import { useSides } from '../sides/context.js';
import type { ScreenDef, StateDef } from './model.js';
import { shownOf, useTried, type Shown, type Tried } from './trying/link.js';
import { useRun } from './trying/store.js';
import { marksOf } from './trying/words.js';
import { carried, directionsPath, lookOf, screenPath, useQueryChange } from './view.js';
import type { Choices } from './DesignTop.js';
import type { MoreItem } from './DesignMore.js';
import { useReviewing, type Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

const defaultState = (screen: ScreenDef) =>
  screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);

function useReviewView(workspace: ReadyWorkspace, screen: ScreenDef) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const state = screen.states.find((s) => s.id === params.get('state')) ?? defaultState(screen);
  const index = screen.states.indexOf(state);
  const run = params.get('run') === '1';
  const pick = (next: StateDef) => change({ state: next.id, try: undefined });
  const tried = useTried(workspace.design, screen, params.get('try'));
  const shown = shownOf(useRun(workspace.design.versionId, screen.id)?.breaks, tried);
  const step = (by: number) =>
    pick(screen.states[(index + by + screen.states.length) % screen.states.length] as StateDef);
  const reset = () => state.id !== defaultState(screen).id && pick(defaultState(screen));
  const next = (list: readonly { id: string }[], current: string) =>
    list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;
  useReviewKeys({
    j: () => step(1),
    k: () => step(-1),
    s: () => change({ skin: next(workspace.design.file.skins, look.skin.id) }),
    v: () => change({ vp: next(workspace.design.file.viewports, look.viewport.id) }),
    Escape: () => void (run && reset()),
  });
  // Run mode opened or closed something: follow it to the state whose start condition that is.
  const opened = (id: string | null) => {
    const match = id === null ? defaultState(screen) : screen.states.find((s) => s.open === id);
    if (match && match.id !== state.id) pick(match);
  };
  return { look, state, index, run, change, pick, step, reset, opened, tried, shown };
}

export type ReviewView = ReturnType<typeof useReviewView>;

/** Agents editing now (decision 006), read only: on this screen, or on another named. */
function AgentActivity({ workspace, screen }: { workspace: ReadyWorkspace; screen: string }) {
  const locks = workspace.answer.editing;
  const lock = locks.find((l) => l.screen === screen) ?? locks[0];
  if (!lock) return null;
  const other = workspace.design.screens.find((s) => s.id === lock.screen);
  return (
    <>
      <Sep />
      <span className="agent-seg" role="status">
        <span className="live-dot pulse" aria-hidden="true" />
        {lock.agent} editing
        {lock.screen !== screen ? <b>{other?.title ?? lock.screen}</b> : null}
      </span>
    </>
  );
}

/** In place of the content profiles while one value is changed. */
function TriedValue({ tried, onClose }: { tried: Tried; onClose: () => void }) {
  return (
    <span className="dz-triedvalue">
      {tried.field.name} · {tried.label}
      <button
        type="button"
        className="icon-btn"
        aria-label="Back to the content as designed"
        {...tip('Back to the content as designed')}
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}

function Controls(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: string;
  percent: number;
  onStates: () => void;
}) {
  const { workspace, view, screen, percent, onStates } = props;
  const { file } = workspace.design;
  const { skin, viewport, profile } = view.look;
  return (
    <DesignDock>
      <Segment
        label="Skin (s)"
        tray
        choices={file.skins.map((s) => ({
          key: s.id,
          label: s.label,
          title: `${s.label} skin (s)`,
          pressed: s.id === skin.id,
          onPick: () => view.change({ skin: s.id }),
        }))}
      />
      <Sep />
      <Segment
        label="Viewport (v)"
        tray
        choices={file.viewports.map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v): ${v.width} px`,
          pressed: v.id === viewport.id,
          onPick: () => view.change({ vp: v.id }),
        }))}
      />
      <span className="dz-dim">{viewport.width} px</span>
      <Sep />
      {view.tried ? (
        <TriedValue tried={view.tried} onClose={() => view.change({ try: undefined })} />
      ) : (
        <Segment
          label="Content profile"
          tray
          choices={file.profiles.map((p) => ({
            key: p.id,
            label: p.label,
            title: `${p.label} content`,
            pressed: p.id === profile.id,
            onPick: () => view.change({ profile: p.id }),
          }))}
        />
      )}
      <Sep />
      <button type="button" className="dock-btn dz-narrow" onClick={onStates}>
        States
      </button>
      <span className="dz-dim" {...tip('The frame is scaled to fit')}>
        Fit {percent} %
      </span>
      <Sep />
      <button
        type="button"
        className="icon-btn dz-run"
        aria-label="Run the prototype"
        aria-pressed={view.run}
        {...tip(view.run ? 'Stop running: Escape goes back to the default state' : 'Run the prototype')}
        onClick={() => view.change({ run: view.run ? undefined : '1' })}
      >
        <Icon name="play" />
        <ShortLabel text="Run" />
      </button>
      <AgentActivity workspace={workspace} screen={screen} />
    </DesignDock>
  );
}

type Drawn = Parameters<typeof ReviewStage>[0]['look'];

/** The findings as outlines, while their panel is open. */
const found = ({ findings }: CheckedHere, { finding }: Reviewing) =>
  findings.map((f) => ({ anchors: f.anchors, severity: f.severity, selected: f.key === finding }));

/** Comments, with what the checks found, or what the value on the page broke. */
function marksFor(
  reviewing: Reviewing,
  checked: CheckedHere,
  { tried, shown }: { tried: Tried | undefined; shown: Shown },
) {
  const { marks, panel } = reviewing;
  if (!marks || panel === 'comments') return marks;
  if (tried) return { ...marks, pins: [], tried: marksOf(shown) };
  return panel === 'checks' ? { ...marks, found: found(checked, reviewing) } : marks;
}

function Stage(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  drawn: Drawn;
  reviewing: Reviewing;
  checked: CheckedHere;
  onScale: (percent: number) => void;
  onElements: (anchors: Anchor[]) => void;
}) {
  const { workspace, view, drawn, reviewing, checked, onScale, onElements } = props;
  const { run } = view;
  const marks = marksFor(reviewing, checked, view);
  const select = (id: string) => {
    const comment = reviewing.mine.find((c) => c.id === id);
    if (comment) reviewing.select(comment);
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions -- a press beside the running page closes it, as Escape does
    <main
      id="design-main"
      className={reviewing.panel !== 'none' ? 'rv-main dz-stage is-talk' : 'rv-main dz-stage'}
      onClick={(event) => run && !(event.target as Element).closest('.dz-fig') && view.reset()}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: ${drawn.screen.title}`}</h1>
      <ReviewStage
        // A new screen starts a new frame, without the last one's result.
        key={drawn.screen.id}
        workspace={workspace}
        look={drawn}
        viewport={view.look.viewport}
        tried={view.tried}
        onScale={onScale}
        onOpened={view.opened}
        marks={marks}
        onPick={reviewing.writing.pick}
        onSelect={select}
        onElements={reviewing.writing.draft ? onElements : undefined}
      />
    </main>
  );
}

function useCommentKeys(reviewing: Reviewing) {
  useReviewKeys({
    t: () => reviewing.setPanel(reviewing.panel === 'comments' ? 'none' : 'comments'),
    h: () => reviewing.setPanel(reviewing.panel === 'checks' ? 'none' : 'checks'),
    c: reviewing.newComment,
    a: reviewing.approve,
    r: reviewing.requestChanges,
  });
}

/** Beside and over the stage: comments or checks, the choice of a comment and the comment box. */
function Panels(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: ScreenDef;
  checked: CheckedHere;
  reviewing: Reviewing;
  elements: Anchor[];
}) {
  const { workspace, reviewing, checked, elements } = props;
  return (
    <>
      {reviewing.panel === 'comments' && <DesignComments workspace={workspace} reviewing={reviewing} />}
      {reviewing.panel === 'checks' && <ChecksPanel {...props} />}
      {checked.runner}
      {reviewing.choosing && <ChangesChoice reviewing={reviewing} />}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </>
  );
}

/** What a direction's Review says and does in place of the design's. */
export interface InDirection {
  top: { screens: Choices; more: MoreItem[] | undefined };
  actions: ReactNode;
  /** The states it added or changed. */
  changed: Set<string>;
}

interface ScreenProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  direction?: InDirection | undefined;
}

function Screen({ workspace, screen, direction }: ScreenProps) {
  const view = useReviewView(workspace, screen);
  const [percent, setPercent] = useState(100);
  const [sheet, setSheet] = useState(false);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { look, state, run } = view;
  const reviewing = useReviewing(workspace, { screen, state, run, look });
  useCommentKeys(reviewing);
  const checked = useCheckHere(
    workspace,
    { screen, state, profile: look.profile.id, skin: look.skin.id },
    look.viewport,
  );
  const drawn = {
    screen,
    state,
    profile: look.profile.id,
    skin: look.skin.id,
    run,
    pin: reviewing.pin,
    fixture: view.tried?.fixture,
  };
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
        {...direction?.top}
      >
        <ReviewActions
          reviewing={reviewing}
          checked={checked}
          index={view.index}
          total={screen.states.length}
          onStep={view.step}
          actions={direction?.actions}
        />
      </DesignTop>
      <Stage
        workspace={workspace}
        view={view}
        drawn={drawn}
        reviewing={reviewing}
        checked={checked}
        onScale={setPercent}
        onElements={setElements}
      />
      <StatesRail
        project={workspace.project}
        title={screen.title}
        screen={screen}
        current={state.id}
        coverage={workspace.coverage}
        changed={direction?.changed}
        directions={workspace.direction ? directionsPath(workspace.project) : undefined}
        open={sheet}
        onClose={() => setSheet(false)}
        onPick={(next) => {
          view.pick(next);
          setSheet(false);
        }}
      />
      <Panels {...{ workspace, view, screen, checked, reviewing, elements }} />
      <Controls
        workspace={workspace}
        view={view}
        screen={screen.id}
        percent={percent}
        onStates={() => setSheet(!sheet)}
      />
    </>
  );
}

/** Follows a case to the state it pairs with. */
function ToState({ workspace, place }: { workspace: ReadyWorkspace; place: string }) {
  const [params] = useQueryChange();
  const [screen = '', state = ''] = place.split('/');
  return <Navigate replace to={screenPath(workspace.project, screen) + carried(params, { state })} />;
}

/** The design's own: a case it does not have, or one version against another. */
function OfDesign({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  const screen = workspace.design.screens.find((s) => s.id === id);
  const against = params.get('against');
  const { pairing } = useSides();
  // A case the design does not have; one that pairs after all shows its state.
  const unit = pairing?.unitOf(params.get('case') ?? '');
  if (unit?.ref) return <ToState workspace={workspace} place={unit.ref} />;
  if (unit) return <NotInDesign workspace={workspace} unit={unit} />;
  if (screen && against) return <DesignCompare workspace={workspace} screen={screen} against={against} />;
  if (screen) return <Screen workspace={workspace} screen={screen} />;
  return <NoScreen workspace={workspace} id={id} />;
}

export function DesignReview(props: { workspace: ReadyWorkspace; direction?: InDirection }) {
  const { workspace, direction } = props;
  const { screen: id = '' } = useParams();
  if (!workspace.direction) return <OfDesign workspace={workspace} id={id} />;
  const screen = workspace.design.screens.find((s) => s.id === id);
  if (!screen) return <NoScreen {...{ workspace, id }} top={direction?.top} />;
  return <Screen {...{ workspace, screen, direction }} />;
}
