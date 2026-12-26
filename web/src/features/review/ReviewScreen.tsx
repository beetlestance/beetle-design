import { useEffect, useMemo, useRef } from 'react';
import { Guide, guideKeys, useGuide } from './Guide.js';
import type { ReviewModel } from './model.js';
import { PathBar } from './PathBar.js';
import { ReviewTalk } from './ReviewTalk.js';
import { ApprovingContext, type Approving } from '../../components/ApproveFoot.js';
import type { Steps } from '../../components/StateSteps.js';
import { personOf } from '../../app/people.js';
import { useRevisionList } from './compare/data.js';
import { useFinished } from './StageCards.js';
import { caseReview, statusOf } from './reviewState.js';
import { Body, type ScreenState } from './ReviewBody.js';
import { ReviewOverlays } from './ReviewOverlays.js';
import { useCommenting } from './useCommenting.js';
import { useReviewFile } from './useReview.js';
import { useRevisionName } from './revisions.js';
import { screenKeys, ScreenTabs, useScreen } from './ScreenTabs.js';
import { cycleShot, shotAt } from './selection.js';
import { useSelection, type Selection } from './useSelection.js';
import { useCommentLinks } from './useCommentLinks.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { nextOf, SURROUNDS, useViewPrefs, type ViewPrefs } from './useViewPrefs.js';
import { nextMode } from './compare/modes.js';
import { useComparing } from './compare/useComparing.js';
import { useCompareLink } from './compare/link.js';
import { Dock, IdleDock, nextCompare, useDockWake } from './Dock.js';
import { useWithDesign } from './against/useWithDesign.js';
import { DesignVersionInPath } from './against/VersionPick.js';
import { comparingOf } from './comparingDock.js';
import { sizeEndsZoom, useStageZoom, zoomKeys, type Boards } from './useStageZoom.js';
import { ExportDialog } from './export/ExportDialog.js';
import { useLayers } from './useLayers.js';
import { CaseScreens, useCaseSide } from './CaseSide.js';
import { goneComments } from './gone.js';
import { ScreenPanel, type PanelTheme } from './ScreenPanel.js';
import { useCaseList } from './useCaseList.js';
import { casesOf, unitsOf, useOpenUnit, useScreenGroups } from './screens.js';
import { useSides } from '../sides/context.js';
import { WITH_PARAM } from '../sides/links.js';

/** What a pinch zooms while comparing with the design: the pages on the stage. */
const PAGES: Boards = { stage: '.rv-stage', boxes: '.dz-fw' };

/** The screens and their states, and each case's review. */
function useReviewOrder(model: ReviewModel, project: string) {
  const review = useReviewFile(project, model.revision.id);
  const sides = useSides();
  const file = review.data?.value;
  const groups = useScreenGroups(model);
  const units = useMemo(() => unitsOf(groups), [groups]);
  const cases = useMemo(() => casesOf(groups), [groups]);
  const reviewOf = (caseId: string) => caseReview(model, file, caseId);
  const statusFor = (caseId: string) => statusOf(file, caseId);
  // The first case waits for the review and the design's order, so that it does not change.
  const settled = !review.isPending && !sides.pending;
  return { groups, units, cases, reviewOf, statusFor, file, settled };
}

/** A Viewer who opens a link to a case (an exported comment's) lands with its comments open. */
function useLinkOpensComments(readOnly: boolean, asked: string | null, layers: ReturnType<typeof useLayers>) {
  const { setPanel } = layers;
  const opened = useRef(false);
  const open = readOnly && asked !== null;
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    setPanel('comments');
  }, [open, setPanel]);
}

/** The place among the states, and the states before and after it. */
function useSteps(model: ReviewModel, sel: Selection, order: ReturnType<typeof useReviewOrder>) {
  const open = useOpenUnit(model, sel);
  const key = sel.absent?.key ?? sel.item?.id;
  const go = (delta: number) => {
    const at = order.units.findIndex((u) => u.key === key);
    const to = order.units[Math.max(0, Math.min(order.units.length - 1, at + delta))];
    if (at >= 0 && to && to.key !== key) open(to);
  };
  const first = order.units[0];
  const at = order.units.findIndex((u) => u.key === key);
  const next = at >= 0 && at < order.units.length - 1 ? () => go(1) : undefined;
  return { open, key, go, next, first: first && (() => open(first)) };
}

/** The keys of the viewer plan. While the guide is open only its own keys work: next and back,
    `?` and Escape to close. */
function useScreenKeys(state: ScreenState, go: (delta: number) => void, toggleList: () => void) {
  const { model, sel, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom, against } = state;
  const [, goScreen] = useScreen();
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
    wake();
  };
  const view = (change: Partial<ViewPrefs>) => () => {
    setPrefs(change);
    wake();
  };
  const closeAll = () => {
    layers.closeAll();
    work.closeComposer();
    work.cancelApprove();
    links.clearField();
  };
  // Escape closes what is open over the comparison first, then stops comparing with the design.
  const open = layers.panel || layers.focus || work.composer;
  const stop = against.on && !open ? () => against.pick(undefined) : closeAll;
  // The guide leaves what is open where it is, so the picture keeps its size. It closes what
  // would be in its way: focus mode.
  const openGuide = () => {
    layers.clearForGuide();
    work.closeComposer();
    work.cancelApprove();
    links.clearField();
    guide.open();
  };
  const keys: KeyMap = {
    j: () => go(1),
    k: () => go(-1),
    l: toggleList,
    f: () => layers.setFocus((on) => !on),
    t: () => layers.togglePanel('comments'),
    h: () => layers.togglePanel('findings'),
    c: () => work.compose(),
    a: () => work.approve(),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => {
      const cmp = compare.active;
      if (against.on) against.pick(against.next);
      else if (cmp?.state === 'ready') compare.link.setMode(nextMode(cmp.options, cmp.mode));
      else if (sel.shot) setPrefs({ compare: nextCompare(model, sel.shot, prefs.compare) });
      wake();
    },
    g: view({ surround: nextOf(SURROUNDS, prefs.surround) }),
    p: view({ dock: prefs.dock === 'pinned' ? 'auto' : 'pinned' }),
    '?': openGuide,
    e: layers.openExport,
    Escape: stop,
    ...screenKeys('review', goScreen),
    ...zoomKeys(zoom, (size) => view({ size })()),
  };
  // While Export comments is open, its dialog owns the keyboard (Escape closes it).
  useReviewKeys(layers.exportOpen ? {} : guide.step === undefined ? keys : guideKeys(guide));
  return openGuide;
}

/** The case on screen, or the case of a removed capture on show (which After may not have). */
function shownCase(sel: Selection, compare: ReturnType<typeof useComparing>) {
  const removed = compare.active && compare.link.removed;
  return { removed: Boolean(removed), current: removed ? compare.active?.removed?.case : sel.item?.id };
}

/** Why what is on view cannot be commented on or decided. */
function lockedBy(name: string, sel: Selection, removed: boolean, cleared: boolean): string | undefined {
  if (cleared && !removed) return 'Its pictures were cleared: comment and approve on a newer version';
  if (removed) return `Not in ${name}: comments and decisions belong to the revision under review`;
  return sel.item && sel.uncaptured ? 'Not captured: open one of its screenshots first' : undefined;
}

/** Why an older version cannot be approved. */
function useOld(model: ReviewModel, project: string, name: string): string | undefined {
  const [newest] = useRevisionList(project).revisions;
  return newest && newest.id !== model.revision.id ? `${name} is read only.` : undefined;
}

/** Leaves the "all reviewed" card for the first case. */
const afterFinished = (finished: ReturnType<typeof useFinished>, open: () => void) => () => {
  finished?.dismiss();
  open();
};

/** The case's name with its screen's. */
const titleOf = (units: ReturnType<typeof useReviewOrder>['units'], key: string | undefined, sel: Selection) =>
  units.find((u) => u.key === key)?.name ?? sel.item?.title ?? '';

/** Everything Review's screen holds: the view, the screens and case, the layers, the guide, the
    comparison, the commenting and the zoom. */
function useReviewScreen(model: ReviewModel, project: string) {
  const [prefs, setStored] = useViewPrefs();
  const order = useReviewOrder(model, project);
  const sel = useSelection(model, order.cases, order.settled);
  const side = useCaseSide(model, sel);
  const steps = useSteps(model, sel, order);
  const against = useWithDesign();
  const layers = useLayers(useCompareLink().before !== undefined || against.on);
  const guide = useGuide(sel.item !== undefined);
  const enabled = guide.step === undefined && !layers.exportOpen;
  const zoom = useStageZoom(sel.item?.id, enabled, against.on ? PAGES : undefined);
  const setPrefs = sizeEndsZoom(zoom, setStored);
  const compare = useComparing(model, project, sel.shot, () => setPrefs({ size: 'actual' }));
  const shown = shownCase(sel, compare);
  const name = useRevisionName(project)(model.revision.id, model.revision.label);
  const locked = lockedBy(name, sel, shown.removed, model.revision.cleared !== undefined);
  const old = useOld(model, project, name);
  // A removed capture belongs to Before: nothing on it can be commented on or decided.
  const target = shown.removed ? { item: undefined, shot: undefined } : sel;
  const work = useCommenting(model, project, { item: target.item, shot: target.shot, locked, old });
  useLinkOpensComments(work.readOnly, sel.asked, layers);
  const links = useCommentLinks(model, work, target.item, sel.comment, () => layers.setPanel('comments'));
  const [awake, wake] = useDockWake();
  const finished = useFinished(model, order.file, order.cases, sel.item?.id);
  const openFirst = steps.first && afterFinished(finished, steps.first);
  const state = {
    ...{ model, sel, side, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom, against },
    ...{ finished, openFirst, openNext: steps.next },
  };
  const list = useCaseList({
    project,
    revision: model.revision.id,
    groups: order.groups,
    current: steps.key,
    reviewOf: order.reviewOf,
    onPick: steps.open,
    filter: layers.filter,
    setFilter: layers.setFilter,
  });
  const onStep = list.steps?.onStep;
  const openGuide = useScreenKeys(state, onStep ? (by) => onStep(by > 0 ? 1 : -1) : steps.go, list.toggle);
  return { state, order, steps, list, shown, locked, old, awake, openGuide };
}

type Screen = ReturnType<typeof useReviewScreen>;

/** Previous and next at the foot of the side panel, through the states in its order. */
function stepsOf({ order, steps, list, shown }: Screen): Steps {
  if (list.steps) return list.steps;
  const current = shown.current ?? steps.key;
  const at = order.units.findIndex((u) => u.key === current);
  return {
    at,
    total: order.units.length,
    previous: at > 0 ? order.units[at - 1]?.name : undefined,
    next: at < 0 ? undefined : order.units[at + 1]?.name,
    onStep: steps.go,
  };
}

/** What the right panel's foot approves; a Viewer has no foot. */
function approvingOf({ state, locked, old }: Screen): Approving | undefined {
  const { work } = state;
  if (work.readOnly) return undefined;
  const { decidedBy, decidedAt } = work.entry;
  const by = decidedBy && personOf(work.people, decidedBy).name;
  return {
    approved: work.status === 'approved' ? { by, at: decidedAt } : undefined,
    why: locked ? `${locked}.` : old,
    off: !work.ready || work.saver.saving,
    onApprove: () => work.approve(),
    onUndo: work.undo,
  };
}

/** The themes a screenshot of the case can be shown in. */
function themeOf({ model, sel }: ScreenState): PanelTheme {
  const { shot } = sel;
  const to = (skin: string) => shot && shotAt(model, shot, skin, shot.viewport);
  return {
    list: model.skins.map(({ id, label }) => ({ id, label, has: to(id) !== undefined })),
    current: shot?.skin,
    onPick: (id) => {
      const next = to(id);
      if (next) sel.pickShot(next);
    },
  };
}

/** The side panel: theme, then screens and states. */
function Side({ screen }: { screen: Screen }) {
  const { state, order, list } = screen;
  const { model, layers } = state;
  const gone = goneComments(model, order.file).length;
  return (
    <ScreenPanel
      list={list}
      theme={themeOf(state)}
      gone={gone}
      goneOpen={layers.panel === 'gone'}
      onGone={() => layers.togglePanel('gone')}
      onExport={layers.openExport}
      steps={stepsOf(screen)}
    />
  );
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const screen = useReviewScreen(model, project);
  const { state, order, awake, openGuide } = screen;
  const { sel, side, layers, guide, zoom, against } = state;
  const [, goScreen] = useScreen();
  const guiding = guide.step !== undefined;
  return (
    <div
      ref={zoom.rootRef}
      className={`rv ${layers.side ? 'has-sides' : 'no-side'} ${layers.focus ? 'is-focus' : ''} ${zoom.className}`}
      style={zoom.style}
      data-guide={guide.part}
    >
      <header className="rv-top" inert={guiding}>
        <PathBar
          project={project}
          model={model}
          screens={<CaseScreens model={model} sel={sel} groups={order.groups} onMatrix={() => goScreen('matrix')} />}
          beside={against.on && <DesignVersionInPath model={model} sel={sel} />}
        />
        <ScreenTabs
          onGuide={openGuide}
          at={side?.at}
          talk={
            <ReviewTalk
              model={state.model}
              work={state.work}
              layers={layers}
              units={order.units}
              current={screen.shown.current ?? screen.steps.key}
              shown={screen.shown.current}
              removed={screen.shown.removed ? screen.locked : undefined}
            />
          }
        />
      </header>
      {layers.side && <Side screen={screen} />}
      <Main screen={screen} awake={awake || guiding} />
      <Guide guide={guide} />
      {layers.exportOpen && <ExportDialog project={project} revision={model.revision.id} {...layers.exportDialog} />}
    </div>
  );
}

/** The dock for the case, or for a state that no case implements; idle with neither. */
function StageDock({ state, removed, awake }: { state: ScreenState; removed: boolean; awake: boolean }) {
  const { model, sel, layers, prefs, setPrefs } = state;
  if (!sel.item && !sel.absent && !removed) return <IdleDock prefs={prefs} />;
  return (
    <Dock
      model={model}
      shot={removed ? undefined : sel.shot}
      prefs={prefs}
      awake={awake}
      onWake={state.wake}
      onPrefs={setPrefs}
      onShot={sel.pickShot}
      onFocus={() => layers.setFocus((on) => !on)}
      focused={layers.focus}
      zoom={state.zoom.zoom}
      scale={state.zoom.shown}
      onPanel={layers.toggleSide}
      panelShown={layers.side}
      {...comparingOf(state)}
    />
  );
}

/** The screenshot, the dock, and what opens over them. Inert while the guide is open. */
function Main({ screen, awake }: { screen: Screen; awake: boolean }) {
  const { state, order, steps } = screen;
  const { model, sel, work, links, layers, guide, compare, against } = state;
  const removed = Boolean(!against.on && compare.active && compare.link.removed);
  const title = titleOf(order.units, steps.key, sel);
  // A finding is outlined on the screenshot alone, so showing one stops comparing with the design.
  const showFinding = (shot: Parameters<typeof sel.pickShot>[0], key: string) =>
    sel.show({ case: shot.case, shot: shot.id, finding: key, [WITH_PARAM]: undefined });
  return (
    <>
      <main
        id="review-main"
        className="rv-main"
        aria-label={against.on ? 'Compare with design' : 'Screenshot'}
        inert={guide.step !== undefined}
      >
        <h1 className="sr-only">
          {sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}
          {against.on && ', compared with the design'}
        </h1>
        <Body state={state} />
        <StageDock state={state} removed={removed} awake={awake} />
        <ApprovingContext.Provider value={approvingOf(screen)}>
          <ReviewOverlays
            model={model}
            work={work}
            links={links}
            item={removed ? undefined : sel.item}
            absent={Boolean(sel.absent)}
            title={title}
            shot={sel.shot}
            panel={layers.panel}
            onPanel={layers.setPanel}
            onShot={sel.pickShot}
            finding={sel.finding}
            onFinding={showFinding}
          />
        </ApprovingContext.Provider>
      </main>
    </>
  );
}
