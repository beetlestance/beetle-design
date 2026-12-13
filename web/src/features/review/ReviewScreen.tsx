import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Dock } from './Dock.js';
import type { ReviewModel, Shot } from './model.js';
import { CaseDetails, PathBar } from './PathBar.js';
import { ReviewLoop } from './ReviewLoop.js';
import { screenKeys, ScreenTabs, useScreen, withChange } from './ScreenTabs.js';
import { currentShot, cycleShot } from './selection.js';
import { Stage, StageNote } from './Stage.js';
import { useReviewKeys } from './useReviewKeys.js';
import { COMPARES, nextOf, SURROUNDS, useViewPrefs } from './useViewPrefs.js';

/** The case and shot live in the link, so a reload or a pasted link opens the same view. */
function useSelection(model: ReviewModel) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('case');
  const caseId = asked ?? model.queue[0]?.item.id;
  const item = caseId ? model.caseById(caseId) : undefined;
  const shot = item ? currentShot(model, item.id, params.get('shot')) : undefined;
  // A finding from the link is highlighted until the reviewer moves to another case or shot.
  const set = (change: Record<string, string | undefined>) =>
    setParams(withChange(params, { finding: undefined, ...change }), { replace: true });
  const finding = Number(params.get('finding') ?? 'NaN');
  const go = (delta: number) => {
    const at = model.queue.findIndex((e) => e.item.id === caseId);
    const target = model.queue[Math.max(0, Math.min(model.queue.length - 1, at + delta))];
    if (target && target.item.id !== caseId) set({ case: target.item.id, shot: undefined });
  };
  return {
    asked,
    item,
    shot,
    finding: Number.isInteger(finding) ? finding : undefined,
    go,
    open: (id: string) => set({ case: id, shot: undefined }),
    pickShot: (s: Shot) => set({ shot: s.id }),
  };
}

function useLayers() {
  const [listOpen, setList] = useState(false);
  const [detailsOpen, setDetails] = useState(false);
  const [focus, setFocus] = useState(false);
  const closeAll = () => {
    setFocus(false);
    setList(false);
    setDetails(false);
  };
  return { listOpen, setList, detailsOpen, setDetails, focus, setFocus, closeAll };
}

export function ReviewScreen({ model, project }: { model: ReviewModel; project: string }) {
  const sel = useSelection(model);
  const layers = useLayers();
  const [prefs, setPrefs] = useViewPrefs();
  const [, goScreen] = useScreen();
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
  };
  useReviewKeys({
    j: () => sel.go(1),
    k: () => sel.go(-1),
    l: () => layers.setList((open) => !open),
    i: () => layers.setDetails((open) => !open),
    f: () => layers.setFocus((on) => !on),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => setPrefs({ compare: nextOf(COMPARES, prefs.compare) }),
    g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
    Escape: layers.closeAll,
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
            current={sel.item.id}
            listOpen={layers.listOpen}
            onList={layers.setList}
            onGo={sel.go}
            onPick={sel.open}
          />
        )}
      </header>
      {layers.detailsOpen && sel.item && (
        <CaseDetails model={model} item={sel.item} onClose={() => layers.setDetails(false)} />
      )}
      <main id="review-main" className="rv-main" aria-label="Screenshot">
        <h1 className="sr-only">{sel.item ? `${model.project.name}: ${sel.item.title}` : model.project.name}</h1>
        <Body model={model} sel={sel} prefs={prefs} />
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
      </main>
    </div>
  );
}

type Selection = ReturnType<typeof useSelection>;

function Body({
  model,
  sel,
  prefs,
}: {
  model: ReviewModel;
  sel: Selection;
  prefs: ReturnType<typeof useViewPrefs>[0];
}) {
  if (sel.item) return <Stage model={model} item={sel.item} shot={sel.shot} prefs={prefs} highlight={sel.finding} />;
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
