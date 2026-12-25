import { useEffect, useMemo, useRef } from 'react';
import { Guide, guideKeys, useGuide } from './Guide.js';
import type { ReviewModel } from './model.js';
import { CaseDetails } from './CaseDetails.js';
import { MoreMenu } from './MoreMenu.js';
import { PathBar } from './PathBar.js';
import { IdleLoop, ReviewLoop } from './ReviewLoop.js';
import { useFinished } from './StageCards.js';
import { caseReview, reviewQueue, statusOf } from './reviewState.js';
import { CommentsButton, DecideButtons } from './ReviewWork.js';
import { Body, type ScreenState } from './ReviewBody.js';
import { ReviewOverlays } from './ReviewOverlays.js';
import { useCommenting, type Commenting } from './useCommenting.js';
import { useReviewFile } from './useReview.js';
import { screenKeys, ScreenTabs, useScreen } from './ScreenTabs.js';
import { cycleShot } from './selection.js';
import { useSelection, type Selection } from './useSelection.js';
import { useCommentLinks } from './useCommentLinks.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { nextOf, SURROUNDS, useViewPrefs, type QueueOrder, type ViewPrefs } from './useViewPrefs.js';
import { nextMode } from './compare/modes.js';
import { useComparing } from './compare/useComparing.js';
import { Dock, IdleDock, nextCompare, useDockWake, type Tray } from './Dock.js';
import { sizeEndsZoom, useStageZoom, zoomKeys } from './useStageZoom.js';
import { ExportDialog } from './export/ExportDialog.js';
import { useLayers } from './useLayers.js';
import { ReadOnly, ReviewerChip } from '../../components/ReadOnly.js';
import { CasePath, CaseSheetButton, CaseStates, CompareWithDesign, useCaseSide } from './CaseSide.js';
import { FindingsButton, ShotFindings } from './ShotFindings.js';

/** The project's review: the queue in the chosen order, and each case's review marks. */
function useReviewOrder(model: ReviewModel, project: string, by: QueueOrder) {
  const review = useReviewFile(project, model.revision.id);
  const file = review.data?.value;
  const queue = useMemo(() => reviewQueue(model, file, by), [model, file, by]);
  const reviewOf = (caseId: string) => caseReview(model, file, caseId);
  const statusFor = (caseId: string) => statusOf(file, caseId);
  return { queue, reviewOf, statusFor, file, settled: !review.isPending };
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
  const { setComments } = layers;
  const opened = useRef(false);
  const open = readOnly && asked !== null;
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    setComments(true);
  }, [open, setComments]);
}

/** The keys of the viewer plan. While the guide is open only its own keys work: next and back,
    `?` and Escape to close. */
function useScreenKeys({ model, sel, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom }: ScreenState) {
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
  const keys: KeyMap = {
    j: () => sel.go(1),
    k: () => sel.go(-1),
    l: () => layers.setList(),
    i: () => layers.setDetails((open) => !open),
    f: () => layers.setFocus((on) => !on),
    t: () => layers.setComments(),
    h: () => layers.setFindings(),
    c: () => work.compose(),
    a: () => work.approve(),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => {
      const cmp = compare.active;
      if (cmp?.state === 'ready') compare.link.setMode(nextMode(cmp.options, cmp.mode));
      else if (sel.shot) setPrefs({ compare: nextCompare(model, sel.shot, prefs.compare) });
      wake();
    },
    g: view({ surround: nextOf(SURROUNDS, prefs.surround) }),
    p: view({ dock: prefs.dock === 'pinned' ? 'auto' : 'pinned' }),
    '?': () => {
      closeAll();
      guide.open();
    },
    e: layers.openExport,
    Escape: closeAll,
    ...screenKeys('review', goScreen),
    ...zoomKeys(zoom, (size) => view({ size })()),
  };
  // While Export comments is open, its dialog owns the keyboard (Escape closes it).
  useReviewKeys(layers.exportOpen ? {} : guide.step === undefined ? keys : guideKeys(guide));
  return closeAll;
}

/** Every case reviewed after the last decision, and All cases opened on the first case. */
function useStageCards(
  model: ReviewModel,
  order: ReturnType<typeof useReviewOrder>,
  sel: Selection,
  layers: ReturnType<typeof useLayers>,
) {
  const finished = useFinished(model, order.file, order.queue, sel.item?.id);
  const first = order.queue[0]?.item.id;
  const openAll = first
    ? () => {
        finished?.dismiss();
        sel.open(first);
        layers.setList(true);
      }
    : undefined;
  return { finished, openAll };
}

/** The case on screen, or the case of a removed capture on show (which After may not have). */
function shownCase(sel: Selection, compare: ReturnType<typeof useComparing>) {
  const removed = compare.active && compare.link.removed;
  return { removed: Boolean(removed), current: removed ? compare.active?.removed?.case : sel.item?.id };
}

/** Why what is on view cannot be commented on or decided. */
function lockedBy(model: ReviewModel, sel: Selection, removed: boolean): string | undefined {
  if (removed) return `Not in ${model.revision.label}: comments and decisions belong to the revision under review`;
  return sel.item && sel.uncaptured ? 'Not captured: open one of its screenshots first' : undefined;
}

/** Everything Review's screen holds: the view, the queue and case, the layers, the guide, the
    comparison, the commenting and the zoom. */
function useReviewScreen(model: ReviewModel, project: string) {
  const [prefs, setStored] = useViewPrefs();
  const order = useReviewOrder(model, project, prefs.order);
  const sel = useSelection(model, order.queue, order.settled);
  const side = useCaseSide(sel);
  const layers = useLayers();
  const guide = useGuide(sel.item !== undefined);
  const zoom = useStageZoom(sel.item?.id, guide.step === undefined && !layers.exportOpen);
  const setPrefs = sizeEndsZoom(zoom, setStored);
  const compare = useComparing(model, project, sel.shot, () => setPrefs({ size: 'actual' }));
  const shown = shownCase(sel, compare);
  const locked = lockedBy(model, sel, shown.removed);
  // A removed capture belongs to Before: nothing on it can be commented on or decided.
  const target = shown.removed ? undefined : sel;
  const work = useCommenting(model, project, { item: target?.item, shot: target?.shot, locked });
  useLinkOpensComments(work.readOnly, sel.asked, layers);
  const links = useCommentLinks(model, work, target?.item, sel.comment, () => layers.setComments(true));
  const [awake, wake] = useDockWake();
  const { finished, openAll } = useStageCards(model, order, sel, layers);
  const state = {
    ...{ model, sel, side, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom },
    ...{ finished, openAll },
  };
  const closeAll = useScreenKeys(state);
  return { state, order, shown, locked, awake, closeAll };
}

/** The review loop at the top right; dimmed while no case is on view. */
function Loop({ screen }: { screen: ReturnType<typeof useReviewScreen> }) {
  const { state, order, shown, locked } = screen;
  const { model, sel, work, layers, prefs, setPrefs } = state;
  if (shown.current === undefined) return <IdleLoop total={order.queue.length} />;
  return (
    <ReviewLoop
      queue={order.queue}
      reviewOf={order.reviewOf}
      current={shown.current}
      order={prefs.order}
      onOrder={(next) => {
        // The case on screen stays put: without one in the link, the queue's first would change.
        if (!sel.asked && sel.item) sel.open(sel.item.id);
        setPrefs({ order: next });
      }}
      listOpen={layers.listOpen}
      onList={layers.setList}
      onExport={layers.openExport}
      onGo={sel.go}
      onPick={sel.open}
      before={
        <>
          <CommentsButton
            work={work}
            open={layers.commentsOpen}
            locked={shown.removed ? locked : undefined}
            onToggle={() => layers.setComments()}
          />
          <FindingsButton
            model={model}
            shot={shown.removed ? undefined : sel.shot}
            open={layers.findingsOpen}
            onToggle={() => layers.setFindings()}
          />
        </>
      }
      after={<LoopEnd work={work} locked={locked} />}
    />
  );
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const screen = useReviewScreen(model, project);
  const { state, order, shown, awake, closeAll } = screen;
  const { sel, side, layers, guide, zoom } = state;
  const [, goScreen] = useScreen();
  const guiding = guide.step !== undefined;
  const openGuide = () => {
    closeAll();
    guide.open();
  };
  const onDetails = () => layers.setDetails((open) => !open);
  const onMatrix = () => goScreen('matrix');
  return (
    <div
      ref={zoom.rootRef}
      className={`rv ${side ? 'has-sides' : ''} ${layers.focus ? 'is-focus' : ''} ${zoom.className}`}
      style={zoom.style}
      data-guide={guide.part}
    >
      <header className="rv-top" inert={guiding}>
        <PathBar
          project={project}
          model={model}
          item={side?.groups ? undefined : sel.item}
          status={sel.item && order.statusFor(sel.item.id)}
          detailsOpen={layers.detailsOpen}
          onDetails={onDetails}
          screens={<CasePath side={side} onMatrix={onMatrix} />}
          more={<MoreMenu project={project} model={model} onGuide={openGuide} />}
        />
        <ScreenTabs onGuide={openGuide} at={side?.at}>
          <Loop screen={screen} />
        </ScreenTabs>
      </header>
      <Main state={state} awake={awake || guiding} />
      <CaseStates
        side={shown.removed ? undefined : side}
        hasCase={sel.item !== undefined}
        statusOf={order.statusFor}
        detailsOpen={layers.detailsOpen}
        onDetails={onDetails}
        onMatrix={onMatrix}
      />
      <Guide guide={guide} />
      {layers.exportOpen && <ExportDialog project={project} revision={model.revision.id} {...layers.exportDialog} />}
    </div>
  );
}

/** While comparing, the dock's tray compares with Before. */
function trayOf(compare: ReturnType<typeof useComparing>): Tray | undefined {
  const cmp = compare.active;
  if (!cmp || cmp.state !== 'ready') return undefined;
  return {
    label: `Comparison with Before ${cmp.labels.before} (b)`,
    options: cmp.options,
    shown: cmp.mode,
    onPick: compare.link.setMode,
  };
}

/** The dock for the case, or for a state that no case implements; idle with neither. */
function StageDock({ state, removed, awake }: { state: ScreenState; removed: boolean; awake: boolean }) {
  const { model, sel, side, layers, prefs, setPrefs, compare } = state;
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
      tray={trayOf(compare)}
      zoom={state.zoom.zoom}
      panel={side?.group && !removed && <CaseSheetButton side={side} />}
      withDesign={side && !removed && <CompareWithDesign side={side} sel={sel} />}
    />
  );
}

/** The screenshot, the dock, and what opens over them. Inert while the guide is open. */
function Main({ state, awake }: { state: ScreenState; awake: boolean }) {
  const { model, sel, work, links, layers, guide, compare } = state;
  const removed = Boolean(compare.active && compare.link.removed);
  return (
    <>
      {layers.detailsOpen && sel.item && (
        <CaseDetails model={model} item={sel.item} onClose={() => layers.setDetails(false)} />
      )}
      <main id="review-main" className="rv-main" aria-label="Screenshot" inert={guide.step !== undefined}>
        <h1 className="sr-only">{sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}</h1>
        <Body state={state} />
        <StageDock state={state} removed={removed} awake={awake} />
        <ReviewOverlays
          model={model}
          work={work}
          links={links}
          item={removed ? undefined : sel.item}
          shot={sel.shot}
          commentsOpen={layers.commentsOpen}
          onCloseComments={() => layers.setComments(false)}
          onShot={sel.pickShot}
        />
        {layers.findingsOpen && !removed && (
          <ShotFindings
            model={model}
            shot={sel.shot}
            selected={sel.finding}
            onSelect={sel.pickFinding}
            onClose={() => layers.setFindings(false)}
          />
        )}
      </main>
    </>
  );
}
