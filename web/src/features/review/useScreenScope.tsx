/* What Review's right panel is about: the state on view, or its whole screen. The tab is in the link
   (`scope=screen`), as in a design's Review; comments, findings, the counts and Approve follow it.
   A screen's states are its cases, and one without a screenshot cannot be approved. */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Approving } from '../../components/ApproveFoot.js';
import { ScopeTabs } from '../../components/ScopeTabs.js';
import { screenFoot, statesSaid, useGoingOnAfter } from '../../components/screenApproval.js';
import { standingSaid } from '../../components/words.js';
import { titleOf } from '../design/model.js';
import type { Group } from '../sides/pairing.js';
import type { Case, ReviewModel } from './model.js';
import { approveScreen } from './reviewEdits.js';
import { caseOf, isOpen, standsAt, type ReviewComment, type ReviewFile, type Status } from './reviewState.js';
import { withChange } from './ScreenTabs.js';
import type { Commenting } from './useCommenting.js';

/** Why a revision without its pictures takes neither comment nor approval. */
export const CLEARED = 'Its pictures were cleared: comment and approve on a newer version';

/** One state of the screen: its case, when a screenshot implements it, and where it stands. */
export interface ScreenState {
  title: string;
  item: Case | undefined;
  status: Status;
}

export interface ScreenComment {
  caseId: string;
  state: string;
  comment: ReviewComment;
  /** Its pin's number on its own state. */
  n: number;
}

/** The whole screen: its states, every comment on them and where it stands. */
export interface WholeScreen {
  title: string;
  states: ScreenState[];
  comments: ScreenComment[];
  status: Status;
  said: string;
  /** What the tabs and the buttons on top count. */
  counts: { comments: number; open: number; findings: number };
}

function statusOfStates(states: ScreenState[]): Status {
  if (states.length > 0 && states.every((s) => s.status === 'approved')) return 'approved';
  return (['changes', 'fixed'] as const).find((s) => states.some((x) => x.status === s)) ?? 'undecided';
}

function wholeOf(model: ReviewModel, file: ReviewFile | undefined, group: Group): WholeScreen {
  const states = group.units.map(({ title, item }) => ({
    title: titleOf(title),
    item,
    status: item ? standsAt(model, file, item.id) : ('undecided' as const),
  }));
  const comments = states.flatMap(({ title, item }) =>
    item
      ? caseOf(file, item.id).comments.map((comment, i) => ({ caseId: item.id, state: title, comment, n: i + 1 }))
      : [],
  );
  const status = statusOfStates(states);
  const waits = comments.filter(({ comment }) => (status === 'fixed' ? comment.status === 'fixed' : isOpen(comment)));
  return {
    title: group.title,
    states,
    comments,
    status,
    said: status === 'approved' ? '' : standingSaid(status, waits.length),
    counts: {
      comments: comments.filter(({ comment }) => comment.status !== 'resolved').length,
      open: comments.filter(({ comment }) => isOpen(comment)).length,
      findings: states.reduce((n, s) => n + (s.item ? model.problemsOf(s.item.id).findings.length : 0), 0),
    },
  };
}

/** The states that wait: those with screenshots to approve, and how many have none. */
function leftOf(model: ReviewModel, whole: WholeScreen | undefined) {
  const left = (whole?.states ?? []).filter((s) => s.status !== 'approved');
  const waiting = left.flatMap(({ item }) => (item && model.shotsOf(item.id).length > 0 ? [item] : []));
  return { total: whole?.states.length ?? 0, waiting, cannot: left.length - waiting.length };
}

interface At {
  model: ReviewModel;
  /** The screen of the state on view; none where the panel is about no screen. */
  group: Group | undefined;
  work: Commenting;
  /** Why the revision on screen takes no approval. */
  why: string | undefined;
  /** Another approval is on its way. */
  busy: boolean;
}

/** Saves the approval of every state that waits, as they are now: one write. */
function approveWaiting({ model, work }: At, waiting: Case[], title: string, saved: () => void) {
  const file = work.review.data?.value;
  // What the reviewer was asked about: a decision or an open comment saved since stops the write.
  const asked = waiting.map(({ id }) => {
    const { decidedAt, comments } = caseOf(file, id);
    return { caseId: id, decidedAt, open: comments.filter(isOpen).map((c) => c.id) };
  });
  const job = {
    edit: approveScreen(model, asked),
    done: `Approved ${statesSaid(asked.length)} of ${title}.`,
    quiet: true,
    what: 'Approve',
    after: 'The screen is as it was.',
    retry: true,
  };
  void work.saver.save(job).then((ok) => ok && saved());
}

/** What the question before Approve says: the states, and the comments that stay open. */
function askOf(work: Commenting, waiting: Case[], whole: WholeScreen | undefined) {
  const file = work.review.data?.value;
  return {
    open: waiting.flatMap(({ id }) => caseOf(file, id).comments.filter(isOpen)).length,
    settles: { title: whole?.title ?? '', count: waiting.length, ofScreen: true },
  };
}

/** Approve for every state of the screen that waits: asked about first. */
function useApproveScreen(at: At, whole: WholeScreen | undefined) {
  const { model, group, work, why, busy } = at;
  const [asking, setAsking] = useState<string>();
  const { total, waiting, cannot } = leftOf(model, whole);
  const goOn = useGoingOnAfter(waiting.length);
  // The review, not the case on view: the screen is approved from a state with no screenshot too.
  const free = work.review.isSuccess && !busy && !work.saver.saving;
  const usable = free && !why && whole !== undefined && waiting.length > 0;
  const approve = () => {
    // A Viewer is told so, as on one state.
    if (work.readOnly) return work.approve();
    if (why) return work.say(why);
    if (usable) setAsking(group?.id);
  };
  const save = () => {
    setAsking(undefined);
    if (!usable) return;
    const from = window.location.href;
    approveWaiting(at, waiting, whole.title, () => goOn(from));
  };
  const foot = screenFoot({ total, waiting: waiting.length, cannot }, ['has no screenshot', 'have no screenshot']);
  const approving: Approving | undefined = work.readOnly
    ? undefined
    : { ...foot, why, off: !usable, onApprove: approve };
  const confirm = {
    ...askOf(work, waiting, whole),
    asking: usable && asking === group?.id,
    save,
    cancel: () => setAsking(undefined),
  };
  return { approving, approve, confirm };
}

function useScreenScope(at: At) {
  const [params, setParams] = useSearchParams();
  const { model, group, work } = at;
  const on = group !== undefined && params.get('scope') === 'screen';
  const whole = on ? wholeOf(model, work.review.data?.value, group) : undefined;
  const pick = (screen: boolean) =>
    setParams(withChange(params, { scope: screen ? 'screen' : undefined }), { replace: true });
  return {
    /** Set while the panel is about the screen. */
    whole,
    tabs: group ? <ScopeTabs onScreen={on} onPick={pick} /> : null,
    ...useApproveScreen(at, whole),
  };
}

export type Scope = ReturnType<typeof useScreenScope>;

interface Viewed {
  groups: Group[];
  /** The state on view. */
  key: string | undefined;
  /** A capture that this revision removed is on view: it has no screen to decide. */
  removed: boolean;
  /** Why an older revision takes no approval. */
  old: string | undefined;
}

/** The panel about the screen of the state on view. While it is, Approve and its key are the
    screen's. */
export function useScopeOf<W extends Commenting & { busy: boolean }>(
  model: ReviewModel,
  { groups, key, removed, old }: Viewed,
  work: W,
) {
  const group = removed ? undefined : groups.find((g) => g.units.some((u) => u.key === key));
  const why = model.revision.cleared === undefined ? old : `${CLEARED}.`;
  const scope = useScreenScope({ model, group, work, why, busy: work.busy });
  return {
    scope,
    screenRef: scope.whole && group?.id,
    approving: scope.whole ? { ...work, approve: scope.approve } : work,
  };
}
