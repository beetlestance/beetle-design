import { useSearchParams } from 'react-router-dom';
import type { Case, QueueEntry, ReviewModel, Shot } from './model.js';
import { COMMENT_PARAM, linkedComment } from './commentLink.js';
import { withChange } from './ScreenTabs.js';
import { currentShot } from './selection.js';
import { REMOVED_PARAM } from './compare/link.js';
import { useSides, type Sides } from '../sides/context.js';
import { shotFor, WANTED_PARAM } from '../sides/links.js';

/** What the link's `case` names: a case, or in a project with a design a `screen/state` of it, which
    is its case or, when nothing implements it, `absent`. */
function namedCase(sides: Sides, named: string | null) {
  const unit = named === null ? undefined : sides.pairing?.unitOf(named);
  if (unit) return { asked: unit.item?.id ?? named, absent: unit.item ? undefined : unit, looking: false };
  return { asked: named, absent: undefined, looking: sides.pending && named?.includes('/') === true };
}

/** The case's shot in the link; or the one in the skin and viewport that the design's side asked
    for, and which of them was not captured. */
function namedShot(sides: Sides, model: ReviewModel, item: Case | undefined, params: URLSearchParams) {
  const wanted = params.get(WANTED_PARAM);
  if (!item) return { uncaptured: wanted ?? undefined };
  const found = wanted ? shotFor(sides, item.id, wanted) : undefined;
  if (wanted && sides.pairing && !found) return { uncaptured: wanted };
  return { shot: found ?? currentShot(model, item.id, params.get('shot')) };
}

/** The case and shot live in the link, so a reload or a pasted link opens the same view. Without
    a case in the link, the first in the queue opens once the review has settled, so it does not
    jump when comment groups arrive. */
export function useSelection(model: ReviewModel, queue: QueueEntry[], settled: boolean) {
  const [params, setParams] = useSearchParams();
  const sides = useSides();
  const { asked, absent, looking } = namedCase(sides, params.get('case'));
  const caseId = asked ?? (settled ? queue[0]?.item.id : undefined);
  const item = caseId ? model.caseById(caseId) : undefined;
  const { shot, uncaptured } = namedShot(sides, model, item, params);
  // A finding or a comment from the link is marked until the reviewer moves to another case or shot.
  const set = (change: Record<string, string | undefined>) =>
    setParams(
      withChange(params, {
        finding: undefined,
        [COMMENT_PARAM]: undefined,
        [REMOVED_PARAM]: undefined,
        [WANTED_PARAM]: undefined,
        ...change,
      }),
      { replace: true },
    );
  const finding = params.get('finding') || undefined;
  const go = (delta: number) => {
    const at = queue.findIndex((e) => e.item.id === caseId);
    const target = queue[Math.max(0, Math.min(queue.length - 1, at + delta))];
    if (target && target.item.id !== caseId) set({ case: target.item.id, shot: undefined });
  };
  return {
    asked,
    absent,
    uncaptured,
    looking,
    settled,
    item,
    shot,
    finding,
    /** The comment the link opens on, when it names one. */
    comment: linkedComment(params),
    go,
    open: (id: string) => set({ case: id, shot: undefined }),
    /** Any other look, such as a state of the design's side. */
    show: (look: Record<string, string | undefined>) => set({ shot: undefined, ...look }),
    pickShot: (s: Shot) => set({ shot: s.id }),
    pickShotId: (id: string) => set({ shot: id }),
    pickFinding: (key: string | undefined) => set({ finding: key }),
    leaveRemoved: () => set({}),
  };
}

export type Selection = ReturnType<typeof useSelection>;
