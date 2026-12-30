/* In Play the panel's foot approves an interaction. Where the state on view waits too, and approving
   the flow would not approve it, the foot says so above that, with an Approve of its own. */
import type { Approving, FlowLine } from '../../components/ApproveFoot.js';
import { useChangedHere } from './changed/context.js';
import type { InteractionApproval } from './useInteractionApproval.js';
import type { Reviewing } from './useReviewing.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

/** Why the state waits; undefined where it does not, or while that is not known. */
function waitsSaid(workspace: ReadyWorkspace, reviewing: Reviewing, verdict: string | undefined) {
  const { approved, lapsed, decision, people } = reviewing;
  if (approved || people === undefined) return undefined;
  if (!lapsed || !decision) return 'This state is not approved';
  // Its approval may yet carry.
  if (verdict === 'comparing' || verdict === 'same') return undefined;
  const at = labelOfId(workspace.answer.versions, decision.version);
  return verdict === 'unread' ? `This state could not be compared with ${at}` : `This state changed since ${at}`;
}

/** What Play's foot says, with the state on view where it waits by itself. */
export function useStateInPlay(
  workspace: ReadyWorkspace,
  reviewing: Reviewing,
  playing: InteractionApproval | undefined,
): Approving | undefined {
  const { place, readOnly, why, writes, approve } = reviewing;
  const verdict = useChangedHere().approvals.get(place);
  const foot = playing?.approving;
  if (!foot || readOnly || why !== undefined || playing.flow?.waits.has(place)) return foot;
  const said = waitsSaid(workspace, reviewing, verdict);
  if (said === undefined) return foot;
  const state: FlowLine = { said, act: 'Approve state', off: writes.saving, onAct: approve };
  const failed = writes.decide.error?.message;
  return { ...foot, state, label: 'Approve interaction', said: failed === undefined ? foot.said : [failed] };
}
