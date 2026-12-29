/* Review of one screen: its states at the left, the live page with its comment pins and findings, comments and
   decisions, and the dock's skin, viewport, profile and Run. In Run the page is live and the chosen
   state follows what it opens. */
import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { VariantsScreen } from '../directions/VariantsScreen.js';
import { ComponentReview } from './ComponentReview.js';
import { DesignCompare } from './DesignCompare.js';
import { partOn, PartCompare } from './PartCompare.js';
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
import { useInteractionApproval } from './useInteractionApproval.js';
import { useMotionHere } from './motionHere.js';
import type { Motion } from './useMotion.js';
import type { Finding } from './breaking/findings.js';
import { carried, screenPath, showsVariants, useQueryChange } from './view.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { FullPill } from './PlayControls.js';
import { PanelTabs } from './PanelTabs.js';
import { pageOfComponent, pagesOf } from './stylesheet/pages.js';
import { toPage } from './stylesheet/section.js';
import { StylesheetReview } from './stylesheet/StylesheetReview.js';

export type { ReviewView };
import { useReviewing, type Reviewing } from './useReviewing.js';
import { countsOf, useScoped } from './useScope.js';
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
  motion: Motion;
}) {
  const { workspace, view, drawn, reviewing, checked, breaks, zoom, chrome, onScale, onElements, inspect } = props;
  const { full } = view.play;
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
      className={`rv-main dz-stage ${
        full ? `surround-${chrome.prefs.surround} is-full` : chrome.classOf(reviewing.panel !== 'none', zoom.panned)
      }`}
      onClick={(event) => drawn.run && !(event.target as Element).closest('.dz-fig') && view.reset()}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: ${drawn.screen.title}`}</h1>
      <ReviewStage
        workspace={workspace}
        look={drawn}
        viewport={breaks.viewport}
        said={breaks.said}
        conditions={breaks.conditions}
        zoom={zoom}
        onScale={onScale}
        onOpened={view.opened}
        play={view.play}
        onEscape={drawn.run ? view.escape : undefined}
        full={full}
        marks={marks}
        onPick={reviewing.writing.pick}
        onSelect={select}
        onElements={reviewing.writing.draft ? onElements : undefined}
        inspect={inspect.on ? inspect : undefined}
        motion={props.motion.link}
      />
    </main>
  );
}

function useCommentKeys(reviewing: Reviewing, approve: () => void, motion: Motion) {
  // Over the Motion tab a panel's key opens that panel; it does not close it.
  const show = (panel: 'comments' | 'checks') => {
    if (motion.mode !== 'play' || !motion.tab || reviewing.panel === 'none') return reviewing.toggle(panel);
    motion.setTab(false);
    reviewing.setPanel(panel);
  };
  // In full screen nothing of the panel is there to show what a key did.
  const keys = {
    t: () => show('comments'),
    h: () => show('checks'),
    c: reviewing.newComment,
    a: approve,
  };
  useReviewKeys(reviewing.play?.full ? {} : keys);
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
  const playing = view.run ? view.play : undefined;
  const list = useDesignList({ workspace, screen: screen.id, current: state.id, onPick: pick, steps, playing });
  useReviewKeys({ j: () => list.steps?.onStep(1), k: () => list.steps?.onStep(-1) });
  return list;
}

interface ScreenProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
}

type AroundProps = Omit<Parameters<typeof DesignPanels>[0], 'tabs' | 'view'> & {
  view: ReviewView;
  zoom: BoardZoom;
  percent: number;
  chrome: StageChrome;
  list: ReturnType<typeof useList>;
  /** The tabs' counts. */
  counts: ReturnType<typeof countsOf>;
};

/** Around the stage: the list at the left, the panels at the right and the bar. */
function Around(props: AroundProps) {
  const { workspace, view, screen, reviewing, chrome, list, zoom, percent, motion } = props;
  const playing = motion?.mode === 'play';
  const under = reviewing.panel === 'checks' ? 'findings' : 'comments';
  const onTab = (tab: string) => {
    motion?.setTab(false);
    reviewing.setPanel(tab === 'findings' ? 'checks' : 'comments');
  };
  return (
    <>
      {chrome.shown && (
        <DesignRailOf
          workspace={workspace}
          list={list}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
        />
      )}
      <DesignPanels
        {...props}
        tabs={
          <PanelTabs
            tab={playing && motion.tab ? 'motion' : under}
            motion={playing ? { count: motion.parts.length, onPick: () => motion.setTab(true) } : undefined}
            comments={props.counts.comments}
            findings={props.counts.tab}
            onTab={onTab}
          />
        }
      />
      <DesignControls
        {...{ workspace, view, zoom, percent, chrome, reviewing }}
        screen={screen.id}
        state={view.state.id}
      />
    </>
  );
}

function Screen({ workspace, screen }: ScreenProps) {
  const view = useReviewView(workspace, screen);
  const [percent, setPercent] = useState(100);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { look, state, run, inspect: inspecting } = view;
  const at = { screen, state, run, inspect: inspecting, look, play: view.play };
  const reviewing = useReviewing(workspace, at);
  const scoped = useScoped(workspace, { screen, look }, reviewing);
  const inspect = useModes(view, `${screen.id}/${state.id}`);
  const playing = run && !reviewing.composing;
  const shownAt = { screen: screen.id, state: state.id, run: playing, turn: view.play.turn, ahead: view.play.ahead };
  const motion = useMotionHere(workspace.design, shownAt, inspect);
  // In Play an interaction is approved, not the state on view.
  const interaction = useInteractionApproval(workspace, view.play, reviewing.people);
  useCommentKeys(reviewing, run ? interaction.approve : scoped.approve, motion);
  // Break UI's findings are listed for the whole screen, so they are marked beside that list alone.
  const listed = reviewing.panel === 'checks' && scoped.whole !== undefined;
  const marked = (listed || reviewing.panel === 'none') && !run && !inspecting;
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
    run: playing,
    inspect: inspecting,
    pin: reviewing.pin,
    fixture: breaks.fixture,
    conditions: breaks.conditions,
  };
  const counts = countsOf(scoped, reviewing, checked, breaks.left.length);
  const list = useList(workspace, screen, view);
  // In full screen only the page and the pill are there.
  const { full } = view.play;
  return (
    <>
      {!full && (
        <DesignTop
          workspace={workspace}
          view="review"
          screen={screen.id}
          at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
        >
          <DesignTalk {...{ reviewing, checked, counts }} />
        </DesignTop>
      )}
      <Stage
        {...{ workspace, view, drawn, reviewing, checked, breaks, zoom, chrome }}
        onScale={setPercent}
        onElements={setElements}
        inspect={inspect}
        motion={motion}
      />
      {full ? (
        <FullPill play={view.play} />
      ) : (
        <Around
          {...{ workspace, view, screen, checked, breaks, reviewing, scoped, elements, inspect, motion }}
          {...{ zoom, percent, chrome, list, counts }}
          playing={interaction}
        />
      )}
    </>
  );
}

/** Follows a case to the state it pairs with. */
function ToState({ workspace, place }: { workspace: ReadyWorkspace; place: string }) {
  const [params] = useQueryChange();
  const [screen = '', state = ''] = place.split('/');
  return <Navigate replace to={screenPath(workspace.project, screen) + carried(params, { state })} />;
}

/** The component the link puts on the stage, and the screen that stays under it. */
function componentOver({ design }: ReadyWorkspace, screen: ScreenDef | undefined, name: string | null) {
  const under = screen ?? design.screens.find((s) => s.id === design.file.entry);
  return name !== null && under && Object.hasOwn(design.components, name) ? { name, screen: under } : undefined;
}

/** A Stylesheet page on the stage, or a component alone, in place of the screen under it. */
function inPlaceOf(workspace: ReadyWorkspace, screen: ScreenDef | undefined, params: URLSearchParams) {
  const { design, project } = workspace;
  const under = screen ?? design.screens.find((s) => s.id === design.file.entry);
  if (!under) return undefined;
  const style = params.get('style');
  if (style !== null && pagesOf(design, design.file.skins[0]?.id ?? '').length > 0)
    return <StylesheetReview workspace={workspace} screen={under} page={style} />;
  const over = componentOver(workspace, screen, params.get('component'));
  if (!over) return undefined;
  // Icons and artworks, and the comments on them, are on their page.
  const piece = pageOfComponent(design, over.name);
  if (piece) {
    const { comment, panel, inspect } = Object.fromEntries(params);
    const at = { ...toPage(piece), comment, panel, inspect };
    return <Navigate replace to={screenPath(project, under.id) + carried(params, at)} />;
  }
  return <ComponentReview workspace={workspace} {...over} />;
}

/** One version against another: the screen, or the component or page the link puts over it. */
function Comparing({ workspace, screen, against }: ScreenProps & { against: string }) {
  const [params] = useQueryChange();
  const part = partOn(workspace.design, params);
  if (!part) return <DesignCompare {...{ workspace, screen, against }} />;
  return <PartCompare key={`${part.kind}/${part.name}`} {...{ workspace, screen, against, part }} />;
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
  if (screen && against) return <Comparing {...{ workspace, screen, against }} />;
  const other = inPlaceOf(workspace, screen, params);
  if (other) return other;
  if (screen) return <Screen workspace={workspace} screen={screen} />;
  return <NoScreen workspace={workspace} id={id} />;
}

export function DesignReview({ workspace }: { workspace: ReadyWorkspace }) {
  const { screen: id = '' } = useParams();
  const [params] = useQueryChange();
  if (showsVariants(params)) return <VariantsScreen workspace={workspace} screen={id} />;
  return <OfDesign workspace={workspace} id={id} />;
}
