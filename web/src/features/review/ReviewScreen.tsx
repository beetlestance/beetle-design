import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDelayed } from '../../components/useDelayed.js';
import { Dock } from './Dock.js';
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
import { useReviewKeys } from './useReviewKeys.js';
import { COMPARES, nextOf, SURROUNDS, useViewPrefs } from './useViewPrefs.js';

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
  const finding = Number(params.get('finding') ?? 'NaN');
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
    finding: Number.isInteger(finding) ? finding : undefined,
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

/** The project's review: the queue in review order, and each case's review marks. */
function useReviewOrder(model: ReviewModel, project: string) {
  const review = useReviewFile(project, model.revision.id);
  const file = review.data?.value;
  const queue = useMemo(() => reviewQueue(model, file), [model, file]);
  const marksOf = (caseId: string) => reviewMarks(caseReview(model, file, caseId));
  return { queue, marksOf, settled: !review.isPending };
}

/** The review keys of the viewer plan: `t` comments, `c` comment, `r` request changes, `a`
    approve. Returns what Escape does: close every layer, the popover and the approval check. */
function useCommentKeys(work: Commenting, layers: ReturnType<typeof useLayers>) {
  useReviewKeys({
    t: () => layers.setComments(),
    c: () => work.compose(),
    r: work.requestChanges,
    a: () => work.approve(),
  });
  return () => {
    layers.closeAll();
    work.closeComposer();
    work.cancelApprove();
  };
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const order = useReviewOrder(model, project);
  const sel = useSelection(model, order.queue, order.settled);
  const work = useCommenting(model, project, sel.item, sel.shot);
  const layers = useLayers();
  const closeAll = useCommentKeys(work, layers);
  const [prefs, setPrefs] = useViewPrefs();
  const [, goScreen] = useScreen();
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
  };
  useReviewKeys({
    j: () => sel.go(1),
    k: () => sel.go(-1),
    l: () => layers.setList(),
    i: () => layers.setDetails((open) => !open),
    f: () => layers.setFocus((on) => !on),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => setPrefs({ compare: nextOf(COMPARES, prefs.compare) }),
    g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
    Escape: closeAll,
    ...screenKeys('review', goScreen),
  });
  return (
    <div className={`rv ${layers.focus ? 'is-focus' : ''}`}>
      <header className="rv-top">
        <PathBar
          project={project}
          model={model}
          item={sel.item}
          detailsOpen={layers.detailsOpen}
          onDetails={() => layers.setDetails((open) => !open)}
        />
        <ScreenTabs />
        {sel.item && (
          <ReviewLoop
            model={model}
            queue={order.queue}
            marksOf={order.marksOf}
            current={sel.item.id}
            listOpen={layers.listOpen}
            onList={layers.setList}
            onGo={sel.go}
            onPick={sel.open}
            before={<CommentsButton work={work} open={layers.commentsOpen} onToggle={() => layers.setComments()} />}
            after={<DecideButtons work={work} />}
          />
        )}
      </header>
      {layers.detailsOpen && sel.item && (
        <CaseDetails model={model} item={sel.item} onClose={() => layers.setDetails(false)} />
      )}
      <main id="review-main" className="rv-main" aria-label="Screenshot">
        <h1 className="sr-only">{sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}</h1>
        <Body model={model} sel={sel} prefs={prefs} pins={<ShotPins work={work} shot={sel.shot} />} />
        {sel.item && (
          <Dock
            model={model}
            shot={sel.shot}
            prefs={prefs}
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
    </div>
  );
}

type Selection = ReturnType<typeof useSelection>;

function Opening() {
  const slow = useDelayed(true);
  return slow ? <p role="status">Opening the review</p> : null;
}

function Body(props: {
  model: ReviewModel;
  sel: Selection;
  prefs: ReturnType<typeof useViewPrefs>[0];
  pins: ReactNode;
}) {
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
