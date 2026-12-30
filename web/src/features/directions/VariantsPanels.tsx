/* The right panel of Compare on variants: the comments, or the findings, of the variant in focus on
   this screen. Approve keeps its place at the foot, off: a variant is not approved. */
import type { Anchor } from '../../../frame/protocol.js';
import { useReadOnly } from '../../app/account.js';
import { ApprovingContext, type Approving } from '../../components/ApproveFoot.js';
import { DesignChecks } from '../design/DesignChecks.js';
import { DesignComments } from '../design/DesignComments.js';
import { DesignComposer } from '../design/DesignComposer.js';
import { DesignExport } from '../design/DesignExport.js';
import { GoneComments } from '../design/GoneComments.js';
import { PanelTabs } from '../design/PanelTabs.js';
import type { CheckedHere } from '../design/useChecks.js';
import { unresolvedHere, type Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';

const nothing = () => undefined;

const OFF: Approving = { why: 'Variants are not approved. Pick one first.', onApprove: nothing, onUndo: nothing };

export function VariantsPanels(props: {
  /** The focused variant's. */
  workspace: ReadyWorkspace;
  reviewing: Reviewing;
  checked: CheckedHere;
  /** It is the only one on view. */
  alone: boolean;
  /** The variant's page is there to be checked. */
  drawn: boolean;
  name: string;
  /** "Inbox · default". */
  place: { screen: string; state: string | undefined };
  elements: Anchor[];
}) {
  const { workspace, reviewing, checked, drawn, name, place, elements } = props;
  const viewer = useReadOnly();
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
    <ApprovingContext.Provider value={viewer ? undefined : OFF}>
      {reviewing.panel === 'comments' && (
        <DesignComments
          workspace={workspace}
          reviewing={reviewing}
          tabs={tabs}
          variant={{ name, screen: place.screen, alone: props.alone }}
        />
      )}
      {reviewing.panel === 'checks' && (
        <DesignChecks
          title={[name, place.screen, place.state].filter(Boolean).join(' · ')}
          version={workspace.design.versionId}
          checked={checked}
          reviewing={reviewing}
          frame={{ tabs, onHide: () => reviewing.setPanel('none') }}
        />
      )}
      {drawn && checked.runner}
      {reviewing.panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
      <DesignExport workspace={workspace} reviewing={reviewing} />
    </ApprovingContext.Provider>
  );
}
