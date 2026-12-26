/* Review of one screen: its states at the left, the live page with its comment pins and findings, comments and
   decisions, and the dock's skin, viewport, profile and Run. In Run the page is live and the chosen
   state follows what it opens. */
import { useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { VariantsScreen } from '../directions/VariantsScreen.js';
import { DesignCompare } from './DesignCompare.js';
import { DesignControls } from './DesignControls.js';
import { DesignPanels } from './DesignPanels.js';
import { DesignTop } from './DesignTop.js';
import { DesignTalk } from './DesignTalk.js';
import { ReviewStage } from './ReviewStage.js';
import { useCheckHere, type CheckedHere } from './useChecks.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { NotInDesign } from './NotInDesign.js';
import { NoScreen } from './NoScreen.js';
import { useSides } from '../sides/context.js';
import type { ScreenDef } from './model.js';
import { findingLink } from './breakUi/link.js';
import { useBreakLook, type BreakLook } from './breakUi/useBreakLook.js';
import { pageOf } from './breaking/store.js';
import { useInspect, type Inspecting } from './useInspect.js';
import type { Finding } from './breaking/findings.js';
import { carried, screenPath, showsVariants, useQueryChange } from './view.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { PanelTabs } from './PanelTabs.js';

export type { ReviewView };
import { unresolvedHere, useReviewing, type Reviewing } from './useReviewing.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import type { ReadyWorkspace } from './workspace.js';

type Drawn = Parameters<typeof ReviewStage>[0]['look'];

/** The findings as outlines, while their panel is open. */
const found = ({ findings }: CheckedHere, { finding }: Reviewing) =>
  findings.map((f) => ({ anchors: f.anchors, severity: f.severity, selected: f.key === finding, name: f.part }));

/** Comments, with what the checks found, or Break UI's findings, numbered. */
function marksFor(reviewing: Reviewing, checked: CheckedHere, breaks: BreakLook, onNumber: (f: Finding) => void) {
  const { marks, panel } = reviewing;
  const closed = panel === 'none';
  if (!marks || (panel !== 'checks' && !closed)) return marks;
  // With the panel closed the numbers stay; what the checks found is outlined only beside its list.
  if (closed && breaks.marks.length === 0) return breaks.looking ? { ...marks, pins: [] } : marks;
  if (closed) return { ...marks, pins: [], numbered: breaks.marks, onNumber };
  const outlined = found(checked, reviewing);
  // While the board is looked at, no pin comes and goes.
  if (breaks.marks.length === 0) return { ...marks, ...(breaks.looking ? { pins: [] } : {}), found: outlined };
  // Over Break UI's marks only the chosen check finding is outlined, and no comment has a pin.
  return { ...marks, pins: [], found: outlined.filter((f) => f.selected), numbered: breaks.marks, onNumber };
}

/** A new screen starts a new frame, without the last one's result. Play keeps its frame, so that one
    screen can move into the next, and starting or ending Play keeps it too. */
function useFrameKey(screen: string, run: boolean): number {
  const at = useRef({ screen, key: 0 });
  if (at.current.screen !== screen) at.current = { screen, key: at.current.key + (run ? 0 : 1) };
  return at.current.key;
}

function Stage(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  drawn: Drawn;
  reviewing: Reviewing;
  checked: CheckedHere;
  breaks: BreakLook;
  zoom: BoardZoom;
  chrome: StageChrome;
  onScale: (percent: number) => void;
  onElements: (anchors: Anchor[]) => void;
  inspect: Inspecting;
}) {
  const { workspace, view, drawn, reviewing, checked, breaks, zoom, chrome, onScale, onElements, inspect } = props;
  const { run } = view;
  const frame = useFrameKey(drawn.screen.id, run);
  const { design } = workspace;
  const open = (finding: Finding) => view.change(findingLink(design, finding, pageOf(design, drawn.screen, finding)));
  const marks = marksFor(reviewing, checked, breaks, open);
  const select = (id: string) => {
    const found = reviewing.mine.find((p) => p.comment.id === id);
    if (found) reviewing.select(found);
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions -- a press beside the running page closes it, as Escape does
    <main
      id="design-main"
      ref={zoom.rootRef}
      className={`rv-main dz-stage ${chrome.classOf(reviewing.panel !== 'none', zoom.panned)}`}
      onClick={(event) => run && !(event.target as Element).closest('.dz-fig') && view.reset()}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: ${drawn.screen.title}`}</h1>
      <ReviewStage
        key={frame}
        workspace={workspace}
        look={drawn}
        viewport={breaks.viewport}
        said={breaks.said}
        conditions={breaks.conditions}
        zoom={zoom}
        onScale={onScale}
        onOpened={view.opened}
        play={view.play}
        marks={marks}
        onPick={reviewing.writing.pick}
        onSelect={select}
        onElements={reviewing.writing.draft ? onElements : undefined}
        inspect={inspect.on ? inspect : undefined}
      />
    </main>
  );
}

/** The Findings tab's count: the checks', once they have answered, and Break UI's. */
function findingsCount({ result, findings }: CheckedHere, broke: number) {
  const checks = result?.reason === null ? findings.length : undefined;
  return { broke, tab: broke > 0 ? (checks ?? 0) + broke : checks };
}

function useCommentKeys(reviewing: Reviewing) {
  useReviewKeys({
    t: () => reviewing.toggle('comments'),
    h: () => reviewing.toggle('checks'),
    c: reviewing.newComment,
    a: reviewing.approve,
  });
}

/** The keys of Inspect and Play, and what Inspect holds. */
function useModes(view: ReviewView, place: string) {
  useReviewKeys({ d: () => view.toggle('inspect'), r: () => view.toggle('play') });
  return useInspect({ place, on: view.inspect, leave: () => view.change({ inspect: undefined }) });
}

/** The side panel's list, and j and k through it. */
function useList(workspace: ReadyWorkspace, screen: ScreenDef, view: ReviewView) {
  const { index: at, total, previous, next, step: onStep, state, pick } = view;
  const steps = { at, total, previous, next, onStep };
  const list = useDesignList({ workspace, screen: screen.id, current: state.id, onPick: pick, steps });
  useReviewKeys({ j: () => list.steps?.onStep(1), k: () => list.steps?.onStep(-1) });
  return list;
}

interface ScreenProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
}

function Screen({ workspace, screen }: ScreenProps) {
  const view = useReviewView(workspace, screen);
  const [percent, setPercent] = useState(100);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { look, state, run, inspect: inspecting } = view;
  const reviewing = useReviewing(workspace, { screen, state, run, inspect: inspecting, look });
  useCommentKeys(reviewing);
  const inspect = useModes(view, `${screen.id}/${state.id}`);
  const marked = (reviewing.panel === 'checks' || reviewing.panel === 'none') && !run && !inspecting;
  const breaks = useBreakLook(workspace, screen, { ...look, state, marked });
  const zoom = useBoardZoom(`${screen.id}/${breaks.viewport.width}`);
  useReviewKeys(zoom.keys);
  const chrome = useStageChrome();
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
    inspect: inspecting,
    pin: reviewing.pin,
    fixture: breaks.fixture,
    conditions: breaks.conditions,
  };
  const counted = findingsCount(checked, breaks.left.length);
  const list = useList(workspace, screen, view);
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
      >
        <DesignTalk {...{ reviewing, checked }} broke={counted.broke} />
      </DesignTop>
      <Stage
        {...{ workspace, view, drawn, reviewing, checked, breaks, zoom, chrome }}
        onScale={setPercent}
        onElements={setElements}
        inspect={inspect}
      />
      {chrome.shown && (
        <DesignRailOf
          workspace={workspace}
          list={list}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
        />
      )}
      <DesignPanels
        {...{ workspace, view, screen, checked, breaks, reviewing, elements, inspect }}
        tabs={
          <PanelTabs
            tab={reviewing.panel === 'checks' ? 'findings' : 'comments'}
            comments={unresolvedHere(reviewing)}
            findings={counted.tab}
            onTab={(tab) => reviewing.setPanel(tab === 'findings' ? 'checks' : 'comments')}
          />
        }
      />
      <DesignControls {...{ workspace, view, zoom, percent, chrome }} screen={screen.id} state={state.id} />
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

export function DesignReview({ workspace }: { workspace: ReadyWorkspace }) {
  const { screen: id = '' } = useParams();
  const [params] = useQueryChange();
  if (showsVariants(params)) return <VariantsScreen workspace={workspace} screen={id} />;
  return <OfDesign workspace={workspace} id={id} />;
}
