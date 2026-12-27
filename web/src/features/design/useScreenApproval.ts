/* Approving a whole screen: every state of it that still waits and loads, in one action, asked about
   first. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useState } from 'react';
import { useReadOnly } from '../../app/account.js';
import type { Approving } from '../../components/ApproveFoot.js';
import { screenFoot, useGoingOnAfter } from '../../components/screenApproval.js';
import { onState } from './commentsHere.js';
import type { ScreenDef } from './model.js';
import { isUnfixed, placedIn } from './places.js';
import { useApproveParts } from './reviewData.js';
import { comboKey, useProgress, type Coverage } from './useCoverage.js';
import { closedTo } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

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

function footOf(screen: ScreenDef, { waiting, fails }: ReturnType<typeof leftOf>, error: string | undefined) {
  const left = { total: screen.states.length, waiting: waiting.length, cannot: fails };
  const words = screenFoot(left, ['does not load', 'do not load']);
  return error === undefined ? words : { ...words, beside: error };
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
  const goOn = useGoingOnAfter(waiting.length);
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
