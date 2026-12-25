import { useEffect, useMemo, useRef } from 'react';
import { Guide, guideKeys, useGuide } from './Guide.js';
import type { ReviewModel } from './model.js';
import { MoreMenu } from './MoreMenu.js';
import { PathBar } from './PathBar.js';
import { IdleLoop, ReviewLoop } from './ReviewLoop.js';
import { useFinished } from './StageCards.js';
import { caseReview, statusOf } from './reviewState.js';
import { CommentsButton, DecideButtons, FindingsButton } from './ReviewWork.js';
import { Body, type ScreenState } from './ReviewBody.js';
import { ReviewOverlays } from './ReviewOverlays.js';
import { useCommenting, type Commenting } from './useCommenting.js';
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
import { comparingOf } from './comparingDock.js';
import { sizeEndsZoom, useStageZoom, zoomKeys, type Boards } from './useStageZoom.js';
import { ExportDialog } from './export/ExportDialog.js';
import { narrow, useLayers } from './useLayers.js';
import { ReadOnly, ReviewerChip } from '../../components/ReadOnly.js';
import { CaseScreens, useCaseSide } from './CaseSide.js';
import { goneComments } from './gone.js';
import { ScreenPanel, type PanelTheme } from './ScreenPanel.js';
import { casesOf, unitsOf, useOpenUnit, useScreenGroups } from './screens.js';
import { useSides } from '../sides/context.js';
import { WITH_PARAM } from '../sides/links.js';
import { SideToggle } from '../sides/SideToggle.js';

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

/** The end of the review loop: Approve, or for a Viewer the Read only note (decision 022). */
function LoopEnd({ work, locked }: { work: Commenting; locked: string | undefined }) {
  if (work.readOnly) return <ReadOnly />;
  return (
    <>
      <DecideButtons work={work} locked={locked} />
      <ReviewerChip />
    </>
  );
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
  return { open, key, go, first: first && (() => open(first)) };
}

/** The keys of the viewer plan. While the guide is open only its own keys work: next and back,
    `?` and Escape to close. */
function useScreenKeys(state: ScreenState, go: (delta: number) => void) {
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
  const open = layers.panel || layers.sheet || layers.focus || work.composer;
  const stop = against.on && !open ? () => against.pick(undefined) : closeAll;
  // The guide leaves what is open where it is, so the picture keeps its size. It closes what
  // would be in its way: focus mode, the screens sheet and, on a narrow window, the panel.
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
    l: () => layers.setNeeds((needs) => !needs),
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
  // A removed capture belongs to Before: nothing on it can be commented on or decided.
  const target = shown.removed ? { item: undefined, shot: undefined } : sel;
  const work = useCommenting(model, project, { item: target.item, shot: target.shot, locked });
  useLinkOpensComments(work.readOnly, sel.asked, layers);
  const links = useCommentLinks(model, work, target.item, sel.comment, () => layers.setPanel('comments'));
  const [awake, wake] = useDockWake();
  const finished = useFinished(model, order.file, order.cases, sel.item?.id);
  const openFirst = steps.first && afterFinished(finished, steps.first);
  const state = {
    ...{ model, sel, side, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom, against },
    ...{ finished, openFirst },
  };
  const openGuide = useScreenKeys(state, steps.go);
  return { state, order, steps, shown, locked, awake, openGuide };
}

type Screen = ReturnType<typeof useReviewScreen>;

/** The review loop at the top right; dimmed while no case is on view. */
function Loop({ screen }: { screen: Screen }) {
  const { state, order, steps, shown, locked } = screen;
  const { model, work, layers } = state;
  const current = shown.current ?? steps.key;
  if (current === undefined) return <IdleLoop total={order.units.length} />;
  return (
    <ReviewLoop
      units={order.units}
      current={current}
      onPick={steps.open}
      before={
        <>
          <CommentsButton
            work={work}
            open={layers.panel === 'comments'}
            gone={layers.panel === 'gone'}
            locked={shown.removed ? locked : undefined}
            onToggle={() => layers.togglePanel('comments')}
          />
          <FindingsButton
            count={shown.current ? model.problemsOf(shown.current).findings.length : 0}
            open={layers.panel === 'findings'}
            onToggle={() => layers.togglePanel('findings')}
          />
        </>
      }
      after={<LoopEnd work={work} locked={locked} />}
    />
  );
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

/** The side panel: theme, screens and states, or what needs you. */
function Side({ screen }: { screen: Screen }) {
  const { state, order, steps } = screen;
  const { model, layers } = state;
  const gone = goneComments(model, order.file).length;
  return (
    <ScreenPanel
      groups={order.groups}
      current={steps.key}
      reviewOf={order.reviewOf}
      onPick={steps.open}
      theme={themeOf(state)}
      needs={layers.needs}
      onNeeds={layers.setNeeds}
      gone={gone}
      goneOpen={layers.panel === 'gone'}
      onGone={() => layers.togglePanel('gone')}
      onExport={layers.openExport}
      open={layers.sheet}
      onClose={() => layers.setSheet(false)}
    />
  );
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const screen = useReviewScreen(model, project);
  const { state, order, awake, openGuide } = screen;
  const { sel, side, layers, guide, zoom } = state;
  const [, goScreen] = useScreen();
  const guiding = guide.step !== undefined;
  const shownSide = layers.side || layers.sheet;
  return (
    <div
      ref={zoom.rootRef}
      className={`rv ${shownSide ? 'has-sides' : 'no-side'} ${layers.focus ? 'is-focus' : ''} ${zoom.className}`}
      style={zoom.style}
      data-guide={guide.part}
    >
      <header className="rv-top" inert={guiding}>
        <PathBar
          project={project}
          model={model}
          screens={
            <>
              <CaseScreens model={model} sel={sel} groups={order.groups} onMatrix={() => goScreen('matrix')} />
              {side && <SideToggle narrow place={{ side: 'implementation', view: 'review', at: side.at }} />}
            </>
          }
          more={<MoreMenu project={project} model={model} onGuide={openGuide} />}
        />
        <ScreenTabs onGuide={openGuide} at={side?.at}>
          <Loop screen={screen} />
        </ScreenTabs>
      </header>
      {shownSide && <Side screen={screen} />}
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
      onFocus={() => layers.setFocus(true)}
      zoom={state.zoom.zoom}
      scale={state.zoom.shown}
      onPanel={layers.toggleSide}
      panelShown={narrow() ? layers.sheet : layers.side}
      {...comparingOf(state, removed)}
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
        <ReviewOverlays
          model={model}
          work={work}
          links={links}
          item={removed ? undefined : sel.item}
          title={title}
          shot={sel.shot}
          panel={layers.panel}
          onPanel={layers.setPanel}
          onShot={sel.pickShot}
          finding={sel.finding}
          onFinding={showFinding}
        />
      </main>
    </>
  );
}
