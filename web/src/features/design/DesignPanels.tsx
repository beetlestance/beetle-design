/* Beside and over a design's stage: comments or checks, those on screens that are gone, the comment
   box and the question before Approve. */
import type { ReactNode } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { ApproveDialog } from '../../components/ApproveDialog.js';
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
    <>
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
          returnFocus={() => document.querySelector<HTMLElement>('.rv-loop .is-approve')}
        />
      )}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </>
  );
}
