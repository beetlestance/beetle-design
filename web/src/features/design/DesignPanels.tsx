/* Beside and over a design's stage: comments or checks, those on screens that are gone, the comment
   box and the question before Approve. */
import type { ReactNode } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { ApproveDialog } from '../../components/ApproveDialog.js';
import { ApprovingContext, type Approving } from '../../components/ApproveFoot.js';
import { personOf } from '../../app/people.js';
import { ChecksPanel } from './ChecksPanel.js';
import { DesignComments } from './DesignComments.js';
import { DesignComposer } from './DesignComposer.js';
import type { ReviewView } from './DesignReview.js';
import type { BreakLook } from './breakUi/useBreakLook.js';
import { GoneComments } from './GoneComments.js';
import { InspectPanel } from './InspectPanel.js';
import { screenSubject, shownId } from './inspectSubject.js';
import type { Inspecting } from './useInspect.js';
import { movedFrom } from './movesInto.js';
import { MotionPanel } from './MotionPanel.js';
import { inspectRows, type Named } from './motionRows.js';
import { partName } from './partName.js';
import type { Motion } from './useMotion.js';
import type { ScreenDef } from './model.js';
import type { CheckedHere } from './useChecks.js';
import type { Reviewing } from './useReviewing.js';
import type { Scoped } from './useScope.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

/** What the panel's foot approves: nothing for a Viewer or a direction, which take no decision. */
function approvingOf(workspace: ReadyWorkspace, reviewing: Reviewing): Approving | undefined {
  if (workspace.direction || reviewing.readOnly) return undefined;
  const { decision, people } = reviewing;
  const carried = decision && decision.version !== workspace.version.id;
  return {
    approved:
      reviewing.approved && decision
        ? {
            by: personOf(people, decision.decidedBy).name,
            at: decision.decidedAt,
            since: carried ? `${labelOfId(workspace.answer.versions, decision.version)} · unchanged` : undefined,
          }
        : undefined,
    why: reviewing.why,
    off: reviewing.writes.saving,
    onApprove: reviewing.approve,
    onUndo: reviewing.undo,
  };
}

/** In Play the page is used, not decided on: Approve is off, and an approval cannot be undone. */
const inPlay = (approving: Approving | undefined): Approving | undefined =>
  approving && {
    approved: approving.approved,
    why: 'Leave Play to approve.',
    onApprove: () => undefined,
  };

/** What the foot approves on the side on view. */
function footOf(
  run: boolean,
  { whole, approval }: Scoped,
  workspace: ReadyWorkspace,
  reviewing: Reviewing,
): Approving | undefined {
  const approving = whole ? approval.approving : approvingOf(workspace, reviewing);
  return run ? inPlay(approving) : approving;
}

/** Inspect has the panel while it is on; in Play, the Motion tab stands where comments or checks would. */
function panelOf(inspecting: boolean, moving: boolean, panel: Reviewing['panel']) {
  if (inspecting && panel !== 'none') return 'inspect';
  return moving && (panel === 'comments' || panel === 'checks') ? 'motion' : panel;
}

/** What Approve asks first: about a state's open comments, or before it approves a whole screen. */
function Asked({ reviewing, approval }: { reviewing: Reviewing; approval: Scoped['approval'] }) {
  const { confirm } = reviewing;
  const returnFocus = () => document.querySelector<HTMLElement>('.ap-foot .btn');
  if (approval.asking)
    return (
      <ApproveDialog
        open={approval.open}
        settles={{ title: approval.title, count: approval.count, ofScreen: true }}
        onApprove={approval.save}
        onCancel={approval.cancel}
        returnFocus={returnFocus}
      />
    );
  if (confirm.open === 0) return null;
  return (
    <ApproveDialog open={confirm.open} onApprove={confirm.save} onCancel={confirm.cancel} returnFocus={returnFocus} />
  );
}

type PanelsProps = {
  workspace: ReadyWorkspace;
  view: Pick<ReviewView, 'look' | 'state' | 'run' | 'change' | 'visit'>;
  screen: ScreenDef;
  checked: CheckedHere;
  breaks: BreakLook;
  reviewing: Reviewing;
  scoped: Scoped;
  elements: Anchor[];
  inspect: Inspecting;
  /** The motion tools, on the screen's own stage. */
  motion?: Motion | undefined;
  /** The head of the comments panel: Comments and Findings. */
  tabs: ReactNode;
  /** The Changes tab, while comparing and it is the one on view. */
  changes?: ReactNode;
};

/** Inspect's panel for the screen, with what the chosen part, or the page, does. */
function Inspected(props: PanelsProps & { named: Named }) {
  const { workspace, view, screen, reviewing, inspect, motion, named } = props;
  const from = (id: string) => movedFrom(workspace.design, id);
  return (
    <InspectPanel
      subject={screenSubject(workspace.design, { ...screen, state: view.state.id }, view.look.profile.id)}
      inspect={inspect}
      onHide={() => reviewing.setPanel('none')}
      onComment={reviewing.readOnly ? undefined : reviewing.commentOn}
      onGo={view.visit}
      page={view.look.viewport}
      moving={motion && { motion, rows: inspectRows(motion.parts, named, from) }}
    />
  );
}

export function DesignPanels(props: PanelsProps) {
  const { workspace, view, screen, reviewing, scoped, checked, elements, inspect, motion } = props;
  const { whole, approval } = scoped;
  // Inspect has the panel while it is on.
  const panel = panelOf(inspect.on, motion?.mode === 'play' && motion.tab, reviewing.panel);
  const named = (part: Anchor) =>
    partName(workspace.design, part, view.look.profile.id, screen.id) ?? `el:${shownId(part.id)}`;
  return (
    <ApprovingContext.Provider value={footOf(view.run, scoped, workspace, reviewing)}>
      {panel === 'inspect' && <Inspected {...props} named={named} />}
      {panel === 'motion' && motion && (
        <MotionPanel motion={motion} named={named} tabs={props.tabs} onHide={() => reviewing.setPanel('none')} />
      )}
      {panel === 'comments' && (
        <DesignComments {...{ workspace, reviewing, whole }} tabs={props.tabs} scope={scoped.tabs} />
      )}
      {panel === 'checks' && <ChecksPanel {...props} />}
      {props.changes}
      {checked.runner}
      {panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      <Asked reviewing={reviewing} approval={approval} />
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </ApprovingContext.Provider>
  );
}
