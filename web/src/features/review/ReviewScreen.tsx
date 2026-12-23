import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useDelayed } from '../../components/useDelayed.js';
import { Guide, guideKeys, useGuide, type GuideState } from './Guide.js';
import type { ReviewModel } from './model.js';
import { CaseDetails } from './CaseDetails.js';
import { MoreMenu } from './MoreMenu.js';
import { PathBar } from './PathBar.js';
import { IdleLoop, ReviewLoop } from './ReviewLoop.js';
import { AllReviewed, UnknownCase, useFinished, type Finished } from './StageCards.js';
import { caseOf, caseReview, reviewQueue } from './reviewState.js';
import { CommentsButton, DecideButtons } from './ReviewWork.js';
import { ReviewOverlays, ShotPins } from './ReviewOverlays.js';
import { useCommenting, type Commenting } from './useCommenting.js';
import { useReviewFile } from './useReview.js';
import { screenKeys, ScreenTabs, useScreen } from './ScreenTabs.js';
import { cycleShot } from './selection.js';
import { useSelection, type Selection } from './useSelection.js';
import { useCommentLinks, type CommentLinks } from './useCommentLinks.js';
import { Stage, StageNote } from './Stage.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { nextOf, SURROUNDS, useViewPrefs, type QueueOrder, type ViewPrefs } from './useViewPrefs.js';
import { CompareBody } from './compare/CompareBody.js';
import { nextMode } from './compare/modes.js';
import { useComparing } from './compare/useComparing.js';
import { Dock, IdleDock, nextCompare, useDockWake, type Tray } from './Dock.js';
import { sizeEndsZoom, useStageZoom, zoomKeys, type StageZoom } from './useStageZoom.js';
import { ExportDialog } from './export/ExportDialog.js';
import { useLayers } from './useLayers.js';
import { ReadOnly, ReviewerChip } from '../../components/ReadOnly.js';

/** The project's review: the queue in the chosen order, and each case's review marks. */
function useReviewOrder(model: ReviewModel, project: string, by: QueueOrder) {
  const review = useReviewFile(project, model.revision.id);
  const file = review.data?.value;
  const queue = useMemo(() => reviewQueue(model, file, by), [model, file, by]);
  const reviewOf = (caseId: string) => caseReview(model, file, caseId);
  const decisionOf = (caseId: string) => caseOf(file, caseId).decision;
  return { queue, reviewOf, decisionOf, file, settled: !review.isPending };
}

/** The end of the review loop: the decisions, or for a Viewer the Read only note (decision 022). */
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

interface ScreenState {
  model: ReviewModel;
  sel: Selection;
  work: Commenting;
  links: CommentLinks;
  layers: ReturnType<typeof useLayers>;
  prefs: ViewPrefs;
  setPrefs: (change: Partial<ViewPrefs>) => void;
  guide: GuideState;
  wake: () => void;
  compare: ReturnType<typeof useComparing>;
  zoom: StageZoom;
  /** Every case reviewed, right after the last decision. */
  finished: Finished | undefined;
  /** Opens All cases on the first case. */
  openAll: (() => void) | undefined;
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
    c: () => work.compose(),
    r: work.requestChanges,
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

/** Everything Review's screen holds: the view, the queue and case, the layers, the guide, the
    comparison, the commenting and the zoom. */
function useReviewScreen(model: ReviewModel, project: string) {
  const [prefs, setStored] = useViewPrefs();
  const order = useReviewOrder(model, project, prefs.order);
  const sel = useSelection(model, order.queue, order.settled);
  const layers = useLayers();
  const guide = useGuide(sel.item !== undefined);
  const zoom = useStageZoom(sel.item?.id, guide.step === undefined && !layers.exportOpen);
  const setPrefs = sizeEndsZoom(zoom, setStored);
  const compare = useComparing(model, project, sel.shot, () => setPrefs({ size: 'actual' }));
  const shown = shownCase(sel, compare);
  // A removed capture belongs to Before: nothing on it can be commented on or decided.
  const work = useCommenting(
    model,
    project,
    shown.removed ? undefined : sel.item,
    shown.removed ? undefined : sel.shot,
  );
  useLinkOpensComments(work.readOnly, sel.asked, layers);
  const links = useCommentLinks(model, work, shown.removed ? undefined : sel.item, sel.comment, () =>
    layers.setComments(true),
  );
  const [awake, wake] = useDockWake();
  const { finished, openAll } = useStageCards(model, order, sel, layers);
  const state = { model, sel, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom, finished, openAll };
  const closeAll = useScreenKeys(state);
  return { state, order, shown, awake, closeAll };
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const { state, order, shown, awake, closeAll } = useReviewScreen(model, project);
  const { sel, work, layers, prefs, setPrefs, guide, zoom } = state;
  const guiding = guide.step !== undefined;
  const openGuide = () => {
    closeAll();
    guide.open();
  };
  const locked = shown.removed
    ? `Not in ${model.revision.label}: comments and decisions belong to the revision under review`
    : undefined;
  return (
    <div
      ref={zoom.rootRef}
      className={`rv ${layers.focus ? 'is-focus' : ''} ${zoom.className}`}
      style={zoom.style}
      data-guide={guide.part}
    >
      <header className="rv-top" inert={guiding}>
        <PathBar
          project={project}
          model={model}
          item={sel.item}
          decision={sel.item && order.decisionOf(sel.item.id)}
          detailsOpen={layers.detailsOpen}
          onDetails={() => layers.setDetails((open) => !open)}
          more={<MoreMenu project={project} model={model} onGuide={openGuide} />}
        />
        <ScreenTabs onGuide={openGuide} />
        {shown.current !== undefined && (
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
              <CommentsButton
                work={work}
                open={layers.commentsOpen}
                locked={locked}
                onToggle={() => layers.setComments()}
              />
            }
            after={<LoopEnd work={work} locked={locked} />}
          />
        )}
        {shown.current === undefined && <IdleLoop total={order.queue.length} />}
      </header>
      <Main state={state} awake={awake || guiding} />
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

/** The screenshot, the dock, and what opens over them. Inert while the guide is open. */
function Main({ state, awake }: { state: ScreenState; awake: boolean }) {
  const { model, sel, work, links, layers, prefs, setPrefs, guide, compare } = state;
  const removed = Boolean(compare.active && compare.link.removed);
  return (
    <>
      {layers.detailsOpen && sel.item && (
        <CaseDetails model={model} item={sel.item} onClose={() => layers.setDetails(false)} />
      )}
      <main id="review-main" className="rv-main" aria-label="Screenshot" inert={guide.step !== undefined}>
        <h1 className="sr-only">{sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}</h1>
        <Body state={state} />
        {sel.item || removed ? (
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
          />
        ) : (
          <IdleDock prefs={prefs} />
        )}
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
      </main>
    </>
  );
}

function Opening() {
  const slow = useDelayed(true);
  return slow ? <p role="status">Opening the review</p> : null;
}

function Body({ state }: { state: ScreenState }) {
  const { model, sel, prefs, work, compare, finished } = state;
  const pins = (place: boolean) => (
    <ShotPins work={work} shot={sel.shot} place={place} linked={state.links.target} onShow={state.links.show} />
  );
  if (finished)
    return (
      <StageNote surround={prefs.surround}>
        <AllReviewed
          finished={finished}
          onFirst={() => {
            finished.dismiss();
            const first = model.queue[0]?.item.id;
            if (first) sel.open(first);
          }}
        />
      </StageNote>
    );
  const plain = <Plain model={model} sel={sel} prefs={prefs} pins={pins} openAll={state.openAll} />;
  const cmp = compare.active;
  if (!cmp) return plain;
  return (
    <CompareBody
      model={model}
      project={model.project.id}
      compare={compare}
      cmp={cmp}
      item={sel.item}
      shot={sel.shot}
      prefs={prefs}
      highlight={sel.finding}
      pins={pins}
      onShot={sel.pickShotId}
      onLeaveRemoved={sel.leaveRemoved}
      plain={plain}
    />
  );
}

function Plain(props: {
  model: ReviewModel;
  sel: Selection;
  prefs: ViewPrefs;
  pins: (place: boolean) => ReactNode;
  openAll: (() => void) | undefined;
}) {
  const { model, sel, prefs, pins } = props;
  if (sel.item)
    return <Stage model={model} item={sel.item} shot={sel.shot} prefs={prefs} highlight={sel.finding} pins={pins} />;
  if (!sel.asked && !sel.settled)
    return (
      <StageNote surround={prefs.surround}>
        <Opening />
      </StageNote>
    );
  return (
    <StageNote surround={prefs.surround}>
      {sel.asked ? (
        <UnknownCase model={model} id={sel.asked} onAll={props.openAll} />
      ) : (
        <p className="stage-title">This revision has no cases</p>
      )}
    </StageNote>
  );
}
