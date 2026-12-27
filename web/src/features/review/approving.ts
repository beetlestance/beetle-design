/* What the right panel's foot approves on the state on view; a Viewer has no foot. While comparing
   with the design it is both sides, or the one that waits. */
import type { Approving } from '../../components/ApproveFoot.js';
import { personOf } from '../../app/people.js';
import { when } from '../home/when.js';
import type { ApprovingWork } from './against/useApproveBoth.js';

/** Who approved and when, of an approval that no longer holds: the screenshots changed, or
    something was said since. */
function beforeSaid({ entry, status, people, changedSince }: ApprovingWork): string | undefined {
  const { decision, decidedBy, decidedAt } = entry;
  if (status === 'approved' || decision !== 'approved' || !decidedBy || !decidedAt) return undefined;
  const since = changedSince ? 'this change' : 'a later comment';
  return `Approved by ${personOf(people, decidedBy).name}, ${when.format(new Date(decidedAt))}, before ${since}`;
}

export function approvingOf(work: ApprovingWork, why: string | undefined): Approving | undefined {
  if (work.readOnly) return undefined;
  const { decidedBy, decidedAt } = work.entry;
  const by = decidedBy && personOf(work.people, decidedBy).name;
  const { approved, since, ...words } = work.both ?? { approved: work.status === 'approved', why };
  return {
    ...words,
    approved: approved ? { by, at: decidedAt, since } : undefined,
    before: beforeSaid(work),
    off: !work.ready || work.saver.saving || work.busy,
    onApprove: () => work.approve(),
    onUndo: work.undo,
  };
}
