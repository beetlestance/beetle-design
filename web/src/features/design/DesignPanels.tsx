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
import { screenSubject } from './inspectSubject.js';
import type { Inspecting } from './useInspect.js';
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
    approvedAs: reviewing.settled && `Approved, ${reviewing.settled}.`,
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

export function DesignPanels(props: {
  workspace: ReadyWorkspace;
  view: Pick<ReviewView, 'look' | 'state' | 'change' | 'visit'>;
  screen: ScreenDef;
  checked: CheckedHere;
  breaks: BreakLook;
  reviewing: Reviewing;
  scoped: Scoped;
  elements: Anchor[];
  inspect: Inspecting;
  /** The head of the comments panel: Comments and Findings. */
  tabs: ReactNode;
  /** The Changes tab, while comparing and it is the one on view. */
  changes?: ReactNode;
}) {
  const { workspace, view, screen, reviewing, scoped, checked, elements, inspect } = props;
  const { whole, approval } = scoped;
  // Inspect has the panel while it is on.
  const panel = inspect.on && reviewing.panel !== 'none' ? 'inspect' : reviewing.panel;
  return (
    <ApprovingContext.Provider value={whole ? approval.approving : approvingOf(workspace, reviewing)}>
      {panel === 'inspect' && (
        <InspectPanel
          subject={screenSubject(workspace.design, screen, view.look.profile.id)}
          inspect={inspect}
          onHide={() => reviewing.setPanel('none')}
          onComment={reviewing.readOnly ? undefined : reviewing.commentOn}
          onGo={view.visit}
        />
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
