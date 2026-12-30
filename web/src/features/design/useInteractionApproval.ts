/* Approving, in Play, one interaction: the picked one, or in a flow with steps the one of the step
   just made or about to be made, with the whole flow above it (useFlowApproval.ts). It takes a named
   version as a state's approval does, and its open comments are asked about first. */
import { useState } from 'react';
import { interactionAt } from '@beetle-design/contracts/interactions';
import { useReadOnly } from '../../app/account.js';
import { personOf, type People } from '../../app/people.js';
import { goingOn } from '../../components/approveNext.js';
import type { Approving } from '../../components/ApproveFoot.js';
import type { Item } from './interactionItems.js';
import { useApproveParts } from './reviewData.js';
import { useFlowApproval } from './useFlowApproval.js';
import { stepOf } from './steps.js';
import { useInteractions } from './useInteractions.js';
import type { Play } from './usePlay.js';
import { closedTo, labelOfId } from './versions.js';
import { NO_WAY, useBrokenFlows } from './ways.js';
import type { ReadyWorkspace } from './workspace.js';

/** In a flow with steps, the interaction of the step just made or about to be made. */
function stepName(play: Play, stuck: number | undefined): { name: string | undefined; none: string } | undefined {
  const steps = play.flow?.steps;
  const places = play.guide.steps;
  if (!steps?.length || !places) return undefined;
  const at = Math.min(play.guide.reached, steps.length - 1);
  const step = steps[at];
  const place = places[at];
  const name = step && place && at !== stuck ? interactionAt(play.model, place, stepOf(step).do) : undefined;
  return { name, none: `There is ${NO_WAY}, so there is nothing to approve.` };
}

/** What Approve is about, and why there is nothing where there is nothing. */
function useTarget(workspace: ReadyWorkspace, play: Play, items: readonly Item[]) {
  const stuck = useBrokenFlows(workspace.project, workspace.design).get(play.flow?.id ?? '');
  const { name, none } = stepName(play, stuck) ?? {
    name: play.picked?.name,
    none: 'Pick an interaction to approve.',
  };
  return { item: items.find((i) => i.name === name), none, walked: stuck === undefined ? play.flow : undefined };
}

/** Who approved it and when, and at which earlier version where it holds here. */
function approvedSaid(workspace: ReadyWorkspace, item: Item, people: People | undefined) {
  const { approval, approved } = item;
  if (!approved || !approval) return undefined;
  const { decidedBy, decidedAt, version } = approval;
  const since =
    version === workspace.design.versionId ? undefined : `${labelOfId(workspace.answer.versions, version)} · unchanged`;
  return { by: personOf(people, decidedBy).name, at: decidedAt, since };
}

const changedSaid = (workspace: ReadyWorkspace, { changed, approval }: Item) =>
  changed && approval
    ? `What it does changed since ${labelOfId(workspace.answer.versions, approval.version)}, where it was approved.`
    : undefined;

interface Foot {
  workspace: ReadyWorkspace;
  item: Item | undefined;
  people: People | undefined;
  why: string | undefined;
  write: ReturnType<typeof useApproveParts>;
  onApprove: () => void;
  onUndo: () => void;
}

/** What the panel's foot says of it. */
function footSaid({ workspace, item, people, why, write, onApprove, onUndo }: Foot): Approving {
  // A failure is said beside the interaction it was of.
  const failed = write.error && write.variables?.interactions?.[0] === item?.name ? write.error.message : undefined;
  return {
    approved: item && approvedSaid(workspace, item, people),
    why,
    before: item && changedSaid(workspace, item),
    said: failed === undefined ? undefined : [failed],
    off: write.isPending,
    onApprove,
    onUndo,
  };
}

const withFlow = (foot: Approving, flow: ReturnType<typeof useFlowApproval>): Approving => ({
  ...foot,
  flow: flow?.line,
  said: flow?.error === undefined ? foot.said : [flow.error],
});

export function useInteractionApproval(workspace: ReadyWorkspace, play: Play, people: People | undefined) {
  const { design, project, direction } = workspace;
  const { items } = useInteractions(workspace, play.running);
  const { item, none, walked } = useTarget(workspace, play, items);
  const viewer = useReadOnly();
  const write = useApproveParts(project);
  const [asking, setAsking] = useState<string>();
  const closed = closedTo(workspace);
  const why = item ? closed : none;
  // A direction takes no approval, and a Viewer gives none.
  const shut = viewer || direction !== undefined;
  const send = (version: string | null, then?: () => void) =>
    item && write.mutate({ components: [], pages: [], interactions: [item.name], version, then });
  const save = () => {
    setAsking(undefined);
    // A flow's next approval is its next step's; a list goes on to the next that waits.
    send(design.versionId, play.flow ? undefined : goingOn());
  };
  const undo = () => {
    if (!shut && !write.isPending) send(null);
  };
  const approve = () => {
    if (shut || why !== undefined || !item || write.isPending) return;
    if (item.approved) return undo();
    if (item.open > 0) setAsking(item.name);
    else save();
  };
  const foot = { workspace, item, people, why, write, onApprove: approve, onUndo: undo };
  const flow = useFlowApproval(workspace, { flow: shut || closed !== undefined ? undefined : walked, items });
  const approving = shut ? undefined : withFlow(footSaid(foot), flow);
  const confirm = {
    open: asking !== undefined && asking === item?.name ? item.open : 0,
    save,
    cancel: () => setAsking(undefined),
  };
  return { approving, approve, confirm, flow };
}

export type InteractionApproval = ReturnType<typeof useInteractionApproval>;
