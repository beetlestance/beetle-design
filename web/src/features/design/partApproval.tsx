/* Approving a component, a sheet of them or a Stylesheet page: the same foot, question and key as a
   state's. Put `PartApproving` around the right panel that shows the part; its `ApproveFoot` then
   approves every part given, in one action. */
import type { DesignPartRef, DesignPartStand, DesignReviewResponse } from '@beetle-design/contracts';
import { useState, type ReactNode } from 'react';
import { useReadOnly } from '../../app/account.js';
import { personOf } from '../../app/people.js';
import { ApproveDialog } from '../../components/ApproveDialog.js';
import { goingOn } from '../../components/approveNext.js';
import { ApprovingContext, type Approving } from '../../components/ApproveFoot.js';
import { EndedApproval } from '../../components/EndedApproval.js';
import { when } from '../home/when.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { isUnfixed } from './places.js';
import { allApproved, alsoWaiting, standsOf } from './partStands.js';
import { drawnWith, settlesOf } from './partStates.js';
import { useApproveParts, useDesignReview } from './reviewData.js';
import { closedTo, labelOfId, type Version } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

export interface PartsAsked {
  workspace: ReadyWorkspace;
  /** Several for a sheet. */
  parts: readonly DesignPartRef[];
  /** The components whose open comments Approve asks about first; left out, those approved. A page
      gives the components it shows. */
  commentsOn?: readonly string[] | undefined;
  /** What a sheet's button and approval are called, such as "Controls". */
  name?: string | undefined;
}

const namesOf = (parts: readonly Pick<DesignPartRef, 'kind' | 'name'>[]) => ({
  components: parts.filter((p) => p.kind === 'component').map((p) => p.name),
  pages: parts.filter((p) => p.kind === 'page').map((p) => p.name),
});

/** The comments not yet fixed on these components, or on these pages of the Stylesheet. */
function openOn(review: DesignReviewResponse | undefined, components: readonly string[], pages: readonly string[]) {
  const on = ({ component, style }: DesignReviewResponse['comments'][number]) =>
    component === undefined ? style !== undefined && pages.includes(style.page) : components.includes(component);
  return (review?.comments ?? []).filter((c) => on(c) && isUnfixed(c)).length;
}

/** What the foot says above Approve of parts approved and changed since: the latest of those
    approvals. */
function ended(
  stands: readonly DesignPartStand[],
  by: (actor: string) => string,
  versions: readonly Version[],
): ReactNode {
  const [latest] = stands
    .flatMap((s) => (s.changed && s.approval ? [s.approval] : []))
    .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  if (!latest) return undefined;
  const { version, decidedBy, decidedAt } = latest;
  return (
    <EndedApproval
      at={labelOfId(versions, version)}
      who={`By ${by(decidedBy)} · ${when.format(new Date(decidedAt))}`}
      next="Changed since. Approve again."
    />
  );
}

/** What the foot says of an approved part whose states still wait on others. One approved by itself
    leaves its states to their screens. */
function alsoSaid(review: DesignReviewResponse, stands: readonly DesignPartStand[]): string[] {
  const also = stands.some((s) => s.approval?.alone) ? undefined : alsoWaiting(review, stands);
  if (!also) return [];
  return [`${also.count} ${also.count === 1 ? 'state also needs' : 'states also need'} ${also.on}`];
}

/** What the foot shows of parts the version has. */
function footOf(
  review: DesignReviewResponse,
  stands: readonly DesignPartStand[],
  said: { name: string | undefined; why: string | undefined; error: string | undefined; versions: readonly Version[] },
): Omit<Approving, 'off' | 'onApprove' | 'onUndo' | 'waiting'> {
  const { name, why, error, versions } = said;
  const by = (actor: string) => personOf(review.people, actor).name;
  const latest = stands.flatMap((s) => s.approval ?? []).sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))[0];
  const approved = allApproved(stands) && latest ? { by: by(latest.decidedBy), at: latest.decidedAt } : undefined;
  const lines = approved ? alsoSaid(review, stands) : [];
  if (error !== undefined) lines.push(error);
  return {
    approved,
    why,
    said: lines.length > 0 ? lines : undefined,
    standing: approved ? undefined : ended(stands, by, versions),
    label: name && `Approve ${name} · ${stands.length}`,
  };
}

/** What can be done: save or withdraw the approval of all of them. */
function usePartWrites(
  { workspace }: PartsAsked,
  stands: readonly DesignPartStand[],
  review: DesignReviewResponse | undefined,
) {
  const write = useApproveParts(workspace.project);
  const send = (version: string | null, alone = false) => {
    const taken = version === null || alone ? [] : drawnWith(review, stands);
    const states = taken.map(({ screen, states }) => ({ screen, states }));
    const then = version === null ? undefined : goingOn();
    write.mutate({ ...namesOf(stands), version, alone, states, then });
  };
  return {
    saving: write.isPending,
    error: write.error?.message,
    save: (alone?: boolean) => send(workspace.design.versionId, alone),
    undo: () => send(null),
  };
}

function usePartApproval(asked: PartsAsked) {
  const { workspace, parts, commentsOn, name } = asked;
  const viewer = useReadOnly();
  const review = useDesignReview(workspace.project).data;
  const [asking, setAsking] = useState(false);
  // What the version has of them: a piece has nothing to approve, and so no foot.
  const stands = standsOf(review, parts);
  const writes = usePartWrites(asked, stands, review);
  const why = closedTo(workspace);
  const named = namesOf(parts);
  const openComments = openOn(review, commentsOn ?? named.components, named.pages);
  const done = allApproved(stands);
  const settles = settlesOf(review, stands, { name, approved: done });
  // A direction takes no decision.
  const shown = viewer || workspace.direction || stands.length === 0 ? undefined : review;
  const usable = shown !== undefined && !writes.saving;
  const save = (alone?: boolean) => {
    setAsking(false);
    writes.save(alone);
  };
  const undo = () => {
    if (usable) writes.undo();
  };
  const approve = () => {
    if (!usable || why) return;
    if (done) undo();
    else if (openComments > 0 || settles) setAsking(true);
    else save();
  };
  const approving: Approving | undefined = shown && {
    ...footOf(shown, stands, { name, why, error: writes.error, versions: workspace.answer.versions }),
    off: writes.saving,
    onApprove: approve,
    onUndo: undo,
    waiting: done && !why && settles ? { ...settles, onAsk: () => usable && setAsking(true) } : undefined,
  };
  const confirm = { asking, open: openComments, settles, save, cancel: () => setAsking(false) };
  return { approving, approve, confirm };
}

export function PartApproving({ children, ...asked }: PartsAsked & { children: ReactNode }) {
  const { approving, approve, confirm } = usePartApproval(asked);
  useReviewKeys({ a: approve });
  return (
    <ApprovingContext.Provider value={approving}>
      {children}
      {confirm.asking && (
        <ApproveDialog
          open={confirm.open}
          settles={confirm.settles}
          onApprove={confirm.save}
          onCancel={confirm.cancel}
          returnFocus={() => document.querySelector<HTMLElement>('.ap-foot .btn')}
        />
      )}
    </ApprovingContext.Provider>
  );
}
