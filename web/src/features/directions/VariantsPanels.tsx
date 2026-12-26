/* The right panel of Compare on variants: the comments, or the findings, of the variant in focus on
   this screen. Its foot approves the screen of today's design, as in Review. */
import type { Anchor } from '../../../frame/protocol.js';
import { ApproveDialog } from '../../components/ApproveDialog.js';
import { ApprovingContext } from '../../components/ApproveFoot.js';
import { DesignChecks } from '../design/DesignChecks.js';
import { DesignComments } from '../design/DesignComments.js';
import { DesignComposer } from '../design/DesignComposer.js';
import { approvingOf } from '../design/DesignPanels.js';
import { GoneComments } from '../design/GoneComments.js';
import { PanelTabs } from '../design/PanelTabs.js';
import type { CheckedHere } from '../design/useChecks.js';
import { unresolvedHere, type Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';

export function VariantsPanels(props: {
  /** The focused variant's. */
  workspace: ReadyWorkspace;
  reviewing: Reviewing;
  checked: CheckedHere;
  /** The variant's page is there to be checked. */
  drawn: boolean;
  today: ReadyWorkspace;
  /** Today's design's own commenting and approving, for the foot. */
  approval: Reviewing;
  name: string;
  /** "Inbox · default". */
  place: { screen: string; state: string | undefined };
  elements: Anchor[];
}) {
  const { workspace, reviewing, checked, drawn, today, approval, name, place, elements } = props;
  const found = checked.result?.reason === null ? checked.findings.length : undefined;
  const tabs = (
    <PanelTabs
      tab={reviewing.panel === 'checks' ? 'findings' : 'comments'}
      comments={unresolvedHere(reviewing)}
      findings={found}
      onTab={(tab) => reviewing.setPanel(tab === 'findings' ? 'checks' : 'comments')}
    />
  );
  return (
    <ApprovingContext.Provider value={approvingOf(today, approval)}>
      {reviewing.panel === 'comments' && (
        <DesignComments
          workspace={workspace}
          reviewing={reviewing}
          tabs={tabs}
          variant={{ name, screen: place.screen }}
        />
      )}
      {reviewing.panel === 'checks' && (
        <DesignChecks
          title={[name, place.screen, place.state].filter(Boolean).join(' · ')}
          version={workspace.design.versionId}
          checked={checked}
          reviewing={reviewing}
          tabs={tabs}
          ran={false}
        >
          {null}
        </DesignChecks>
      )}
      {drawn && checked.runner}
      {reviewing.panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {approval.confirm.open > 0 && (
        <ApproveDialog
          open={approval.confirm.open}
          onApprove={approval.confirm.save}
          onCancel={approval.confirm.cancel}
          returnFocus={() => document.querySelector<HTMLElement>('.ap-foot .is-approve')}
        />
      )}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </ApprovingContext.Provider>
  );
}
