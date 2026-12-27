/* What the right panel's foot approves on the state on view; a Viewer has no foot. While comparing
   with the design it is both sides, or the one that waits. */
import type { Approving } from '../../components/ApproveFoot.js';
import { personOf } from '../../app/people.js';
import { when } from '../home/when.js';
import type { ApprovingWork } from './against/useApproveBoth.js';
import { lapseSaid } from './lapse.js';
import type { ReviewModel } from './model.js';

/** Who approved and when, of an approval that a later comment ended. */
function beforeSaid({ entry, status, people }: ApprovingWork): string | undefined {
  const { decision, decidedBy, decidedAt, comments } = entry;
  if (status === 'approved' || decision !== 'approved' || !decidedBy || !decidedAt) return undefined;
  const since = Date.parse(decidedAt);
  if (!comments.some((c) => Date.parse(c.reopenedAt ?? c.at ?? '') > since)) return undefined;
  return `Approved by ${personOf(people, decidedBy).name}, ${when.format(new Date(decidedAt))}, before a later comment`;
}

/** What newer screenshots changed comes before what else is said above Approve. */
function saidOf(changed: string | undefined, said: string[] | undefined): string[] | undefined {
  return changed === undefined ? said : [changed, ...(said ?? [])];
}

export function approvingOf(model: ReviewModel, work: ApprovingWork, why: string | undefined): Approving | undefined {
  if (work.readOnly) return undefined;
  const { decidedBy, decidedAt } = work.entry;
  const by = decidedBy && personOf(work.people, decidedBy).name;
  const { approved, since, ...words } = work.both ?? { approved: work.status === 'approved', why };
  const lapsed = lapseSaid(model, work);
  return {
    ...words,
    said: saidOf(lapsed.what, 'said' in words ? words.said : undefined),
    approved: approved ? { by, at: decidedAt, since } : undefined,
    before: lapsed.before ?? beforeSaid(work),
    off: !work.ready || work.saver.saving || work.busy,
    onApprove: () => work.approve(),
    onUndo: work.undo,
  };
}
