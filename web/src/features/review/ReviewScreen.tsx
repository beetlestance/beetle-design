import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDelayed } from '../../components/useDelayed.js';
import { Dock } from './Dock.js';
import { Guide, useGuide, type GuideState } from './Guide.js';
import type { QueueEntry, ReviewModel, Shot } from './model.js';
import { CaseDetails, PathBar } from './PathBar.js';
import { ReviewLoop } from './ReviewLoop.js';
import { caseReview, reviewMarks, reviewQueue } from './reviewState.js';
import { CommentsButton, DecideButtons } from './ReviewWork.js';
import { ReviewOverlays, ShotPins } from './ReviewOverlays.js';
import { useCommenting, type Commenting } from './useCommenting.js';
import { useReviewFile } from './useReview.js';
import { screenKeys, ScreenTabs, useScreen, withChange } from './ScreenTabs.js';
import { currentShot, cycleShot } from './selection.js';
import { Stage, StageNote } from './Stage.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { COMPARES, nextOf, SURROUNDS, useViewPrefs, type QueueOrder, type ViewPrefs } from './useViewPrefs.js';

/** The case and shot live in the link, so a reload or a pasted link opens the same view. Without
    a case in the link, the first in the queue opens once the review has settled, so it does not
    jump when comment groups arrive. */
function useSelection(model: ReviewModel, queue: QueueEntry[], settled: boolean) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('case');
  const caseId = asked ?? (settled ? queue[0]?.item.id : undefined);
  const item = caseId ? model.caseById(caseId) : undefined;
  const shot = item ? currentShot(model, item.id, params.get('shot')) : undefined;
  // A finding from the link is highlighted until the reviewer moves to another case or shot.
  const set = (change: Record<string, string | undefined>) =>
    setParams(withChange(params, { finding: undefined, ...change }), { replace: true });
  const finding = params.get('finding') || undefined;
  const go = (delta: number) => {
    const at = queue.findIndex((e) => e.item.id === caseId);
    const target = queue[Math.max(0, Math.min(queue.length - 1, at + delta))];
    if (target && target.item.id !== caseId) set({ case: target.item.id, shot: undefined });
  };
  return {
    asked,
    settled,
    item,
    shot,
    finding,
    go,
    open: (id: string) => set({ case: id, shot: undefined }),
    pickShot: (s: Shot) => set({ shot: s.id }),
  };
}

/** Floating layers. The queue and the comments panel drop below the loop one at a time. */
function useLayers() {
  const [drop, setDrop] = useState<'list' | 'comments'>();
  const [detailsOpen, setDetails] = useState(false);
  const [focus, setFocus] = useState(false);
  const toggle = (which: 'list' | 'comments') => (open?: boolean) =>
    setDrop((now) => ((open ?? now !== which) ? which : now === which ? undefined : now));
  const closeAll = () => {
    setFocus(false);
    setDrop(undefined);
    setDetails(false);
  };
  return {
    listOpen: drop === 'list',
    setList: toggle('list'),
    commentsOpen: drop === 'comments',
    setComments: toggle('comments'),
    detailsOpen,
    setDetails,
    focus,
    setFocus,
    closeAll,
  };
}

/** The project's review: the queue in the chosen order, and each case's review marks. */
function useReviewOrder(model: ReviewModel, project: string, by: QueueOrder) {
  const review = useReviewFile(project, model.revision.id);
  const file = review.data?.value;
  const queue = useMemo(() => reviewQueue(model, file, by), [model, file, by]);
  const marksOf = (caseId: string) => reviewMarks(caseReview(model, file, caseId));
  return { queue, marksOf, settled: !review.isPending };
}

/** A dock key shows an unpinned dock for a moment, so the change it made can be seen. */
function useDockWake(): [boolean, () => void] {
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wake = () => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), WAKE_MS);
  };
  return [awake, wake];
}

const WAKE_MS = 1500;

interface ScreenState {
  model: ReviewModel;
  sel: Selection;
  work: Commenting;
  layers: ReturnType<typeof useLayers>;
  prefs: ViewPrefs;
  setPrefs: (change: Partial<ViewPrefs>) => void;
  guide: GuideState;
  wake: () => void;
}

/** The keys of the viewer plan. While the guide is open only its own keys work: next and back,
    `?` and Escape to close. */
function useScreenKeys({ model, sel, work, layers, prefs, setPrefs, guide, wake }: ScreenState) {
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
    b: view({ compare: nextOf(COMPARES, prefs.compare) }),
    g: view({ surround: nextOf(SURROUNDS, prefs.surround) }),
    p: view({ dock: prefs.dock === 'pinned' ? 'auto' : 'pinned' }),
    '?': () => {
      closeAll();
      guide.open();
    },
    Escape: closeAll,
    ...screenKeys('review', goScreen),
  };
  const guideKeys: KeyMap = { j: () => guide.go(1), k: () => guide.go(-1), '?': guide.close, Escape: guide.close };
  useReviewKeys(guide.step === undefined ? keys : guideKeys);
  return closeAll;
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [prefs, setPrefs] = useViewPrefs();
  const order = useReviewOrder(model, project, prefs.order);
  const sel = useSelection(model, order.queue, order.settled);
  const work = useCommenting(model, project, sel.item, sel.shot);
  const layers = useLayers();
  const guide = useGuide(sel.item !== undefined);
  const [awake, wake] = useDockWake();
  const closeAll = useScreenKeys({ model, sel, work, layers, prefs, setPrefs, guide, wake });
  const guiding = guide.step !== undefined;
  const openGuide = () => {
    closeAll();
    guide.open();
  };
  return (
    <div className={`rv ${layers.focus ? 'is-focus' : ''}`} data-guide={guide.part}>
      <header className="rv-top" inert={guiding}>
        <PathBar
          project={project}
          model={model}
          item={sel.item}
          detailsOpen={layers.detailsOpen}
          onDetails={() => layers.setDetails((open) => !open)}
        />
        <ScreenTabs onGuide={openGuide} />
        {sel.item && (
          <ReviewLoop
            model={model}
            queue={order.queue}
            marksOf={order.marksOf}
            current={sel.item.id}
            order={prefs.order}
            onOrder={(next) => {
              // The case on screen stays put: without one in the link, the queue's first would change.
              if (!sel.asked && sel.item) sel.open(sel.item.id);
              setPrefs({ order: next });
            }}
            listOpen={layers.listOpen}
            onList={layers.setList}
            onGo={sel.go}
            onPick={sel.open}
            before={<CommentsButton work={work} open={layers.commentsOpen} onToggle={() => layers.setComments()} />}
            after={<DecideButtons work={work} />}
          />
        )}
      </header>
      <Main state={{ model, sel, work, layers, prefs, setPrefs, guide, wake }} awake={awake || guiding} />
      <Guide guide={guide} />
    </div>
  );
}

/** The screenshot, the dock, and what opens over them. Inert while the guide is open. */
function Main({ state, awake }: { state: ScreenState; awake: boolean }) {
  const { model, sel, work, layers, prefs, setPrefs, guide } = state;
  return (
    <>
      {layers.detailsOpen && sel.item && (
        <CaseDetails model={model} item={sel.item} onClose={() => layers.setDetails(false)} />
      )}
      <main id="review-main" className="rv-main" aria-label="Screenshot" inert={guide.step !== undefined}>
        <h1 className="sr-only">{sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}</h1>
        <Body model={model} sel={sel} prefs={prefs} pins={<ShotPins work={work} shot={sel.shot} />} />
        {sel.item && (
          <Dock
            model={model}
            shot={sel.shot}
            prefs={prefs}
            awake={awake}
            onPrefs={setPrefs}
            onShot={sel.pickShot}
            onFocus={() => layers.setFocus(true)}
          />
        )}
        <ReviewOverlays
          model={model}
          work={work}
          item={sel.item}
          shot={sel.shot}
          commentsOpen={layers.commentsOpen}
          onCloseComments={() => layers.setComments(false)}
          onShot={sel.pickShot}
        />
      </main>
    </>
  );
}

type Selection = ReturnType<typeof useSelection>;

function Opening() {
  const slow = useDelayed(true);
  return slow ? <p role="status">Opening the review</p> : null;
}

function Body(props: { model: ReviewModel; sel: Selection; prefs: ViewPrefs; pins: ReactNode }) {
  const { model, sel, prefs, pins } = props;
  if (sel.item)
    return <Stage model={model} item={sel.item} shot={sel.shot} prefs={prefs} highlight={sel.finding} overlay={pins} />;
  if (!sel.asked && !sel.settled)
    return (
      <StageNote surround={prefs.surround}>
        <Opening />
      </StageNote>
    );
  const first = model.queue[0]?.item.id;
  return (
    <StageNote surround={prefs.surround}>
      {sel.asked ? (
        <>
          <p className="stage-title">
            No case <code>{sel.asked}</code> in this revision
          </p>
          {first && (
            <button type="button" className="btn" onClick={() => sel.open(first)}>
              Open the first case
            </button>
          )}
        </>
      ) : (
        <p className="stage-title">This revision has no cases</p>
      )}
    </StageNote>
  );
}
