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
import type { ScreenDef } from './model.js';
import type { CheckedHere } from './useChecks.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

/** What the panel's foot approves: nothing for a Viewer, nor a variant, which takes no decision. */
export function approvingOf(workspace: ReadyWorkspace, reviewing: Reviewing): Approving | undefined {
  if (workspace.direction || reviewing.readOnly) return undefined;
  const { decision, people } = reviewing;
  return {
    approved:
      reviewing.approved && decision
        ? { by: personOf(people, decision.decidedBy).name, at: decision.decidedAt }
        : undefined,
    why: reviewing.why,
    off: reviewing.writes.saving,
    onApprove: reviewing.approve,
    onUndo: reviewing.undo,
  };
}

export function DesignPanels(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: ScreenDef;
  checked: CheckedHere;
  breaks: BreakLook;
  reviewing: Reviewing;
  elements: Anchor[];
  /** The head of the comments panel: Comments and Findings. */
  tabs: ReactNode;
}) {
  const { workspace, reviewing, checked, elements } = props;
  return (
    <ApprovingContext.Provider value={approvingOf(workspace, reviewing)}>
      {reviewing.panel === 'comments' && (
        <DesignComments workspace={workspace} reviewing={reviewing} tabs={props.tabs} />
      )}
      {reviewing.panel === 'checks' && <ChecksPanel {...props} />}
      {checked.runner}
      {reviewing.panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {reviewing.confirm.open > 0 && (
        <ApproveDialog
          open={reviewing.confirm.open}
          onApprove={reviewing.confirm.save}
          onCancel={reviewing.confirm.cancel}
          returnFocus={() => document.querySelector<HTMLElement>('.ap-foot .is-approve')}
        />
      )}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </ApprovingContext.Provider>
  );
}
