/* Approving a whole screen: every state of it that still waits and loads, in one action, asked about
   first. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useEffect, useRef, useState } from 'react';
import { useReadOnly } from '../../app/account.js';
import { goingOn } from '../../components/approveNext.js';
import type { Approving } from '../../components/ApproveFoot.js';
import { onState } from './commentsHere.js';
import type { ScreenDef } from './model.js';
import { isUnfixed, placedIn } from './places.js';
import { useApproveParts } from './reviewData.js';
import { comboKey, useProgress, type Coverage } from './useCoverage.js';
import { closedTo } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const said = (n: number) => (n === 1 ? '1 state' : `${n} states`);

/** The screen's states that are not approved: those that wait, and those that do not load. */
function leftOf(
  screen: ScreenDef,
  profile: string,
  { review, loaded }: { review: DesignReviewResponse | undefined; loaded: Coverage['results'] },
) {
  const stands = review?.stateStatuses[screen.id];
  const left = screen.states.map((s) => s.id).filter((id) => stands?.[id] !== 'approved');
  const failing = (id: string) => loaded.get(comboKey(screen.id, id, profile))?.ok === false;
  return { waiting: left.filter((id) => !failing(id)), fails: left.filter(failing).length };
}

/** What the foot says of the screen: how many states are approved, and those that cannot be. */
function besideOf(total: number, waiting: number, failed: number) {
  const approved = `${total - waiting - failed} of ${total} states ${total === 1 ? 'is' : 'are'} approved`;
  return failed > 0 ? `${approved}, ${failed} ${failed === 1 ? 'does' : 'do'} not load` : approved;
}

/** Goes on to the next that waits. It is known once the review is read again and none is left here:
    before that it is a state of this screen, just approved. */
function useGoingOn(left: number) {
  const from = useRef<string>(undefined);
  useEffect(() => {
    const asked = from.current;
    if (left > 0 || asked === undefined) return;
    from.current = undefined;
    // After the panel's list has said which it is.
    setTimeout(() => window.location.href === asked && goingOn()());
  }, [left]);
  return (href: string) => {
    from.current = href;
  };
}

function footOf(screen: ScreenDef, { waiting, fails }: ReturnType<typeof leftOf>, error: string | undefined) {
  const total = screen.states.length;
  return {
    approved: waiting.length + fails === 0 ? {} : undefined,
    approvedAs: `Approved, ${total === 1 ? 'its one state' : `all ${total} states`}`,
    beside: error ?? besideOf(total, waiting.length, fails),
    label: waiting.length > 0 ? `Approve ${said(waiting.length)}` : 'Approve',
  };
}

export function useScreenApproval(
  workspace: ReadyWorkspace,
  screen: ScreenDef,
  profile: string,
  review: DesignReviewResponse | undefined,
) {
  const { project, design } = workspace;
  const taken = !useReadOnly() && !workspace.direction && review !== undefined;
  const loaded = useProgress(workspace.coverage).results;
  const write = useApproveParts(project);
  const [asking, setAsking] = useState(false);
  const left = leftOf(screen, profile, { review, loaded });
  const { waiting } = left;
  const goOn = useGoingOn(waiting.length);
  const why = closedTo(workspace);

  const save = () => {
    setAsking(false);
    const states = [{ screen: screen.id, states: waiting }];
    const from = window.location.href;
    write.mutate({ components: [], pages: [], version: design.versionId, states, then: () => goOn(from) });
  };
  const usable = taken && !why && !write.isPending && waiting.length > 0;
  const approve = () => {
    if (usable) setAsking(true);
  };
  const open = (review?.comments ?? [])
    .map((c) => placedIn(design, c))
    .filter((p) => isUnfixed(p.comment) && waiting.some((state) => onState(p, screen.id, state))).length;
  const approving: Approving | undefined = taken
    ? { ...footOf(screen, left, write.error?.message), why, off: !usable, onApprove: approve }
    : undefined;
  const cancel = () => setAsking(false);
  return { approving, approve, asking, open, count: waiting.length, title: screen.title, save, cancel };
}
