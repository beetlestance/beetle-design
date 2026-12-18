import { useSearchParams } from 'react-router-dom';
import type { QueueEntry, ReviewModel, Shot } from './model.js';
import { COMMENT_PARAM, linkedComment } from './commentLink.js';
import { withChange } from './ScreenTabs.js';
import { currentShot } from './selection.js';
import { REMOVED_PARAM } from './compare/link.js';

/** The case and shot live in the link, so a reload or a pasted link opens the same view. Without
    a case in the link, the first in the queue opens once the review has settled, so it does not
    jump when comment groups arrive. */
export function useSelection(model: ReviewModel, queue: QueueEntry[], settled: boolean) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('case');
  const caseId = asked ?? (settled ? queue[0]?.item.id : undefined);
  const item = caseId ? model.caseById(caseId) : undefined;
  const shot = item ? currentShot(model, item.id, params.get('shot')) : undefined;
  // A finding or a comment from the link is marked until the reviewer moves to another case or shot.
  const set = (change: Record<string, string | undefined>) =>
    setParams(
      withChange(params, { finding: undefined, [COMMENT_PARAM]: undefined, [REMOVED_PARAM]: undefined, ...change }),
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
    settled,
    item,
    shot,
    finding,
    /** The comment the link opens on, when it names one. */
    comment: linkedComment(params),
    go,
    open: (id: string) => set({ case: id, shot: undefined }),
    pickShot: (s: Shot) => set({ shot: s.id }),
    pickShotId: (id: string) => set({ shot: id }),
    leaveRemoved: () => set({}),
  };
}

export type Selection = ReturnType<typeof useSelection>;
