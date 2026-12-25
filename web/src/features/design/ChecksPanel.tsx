/* Review's Checks panel: what the checks found on the combination on view and, on the design, the
   way to try content. */
import { useRef, useState, type ReactNode } from 'react';
import { DesignChecks } from './DesignChecks.js';
import type { ReviewView } from './DesignReview.js';
import { stateName, type ScreenDef } from './model.js';
import { ContentPanel, ContentSection } from './trying/ContentPanel.js';
import type { CheckedHere } from './useChecks.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

export function ChecksPanel(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: ScreenDef;
  checked: CheckedHere;
  reviewing: Reviewing;
  tabs: ReactNode;
}) {
  const { workspace, view, screen, checked, reviewing } = props;
  const { design } = workspace;
  const { tried, shown, change } = view;
  const [said, say] = useState('');
  const moving = useRef(false);
  const title = `${screen.title} · ${stateName(view.state.id)}`;
  const at = { project: workspace.project, design, screen, skin: view.look.skin.id, change, say, moving };
  // Content is tried, and its breaks sorted, on the design only.
  if (workspace.direction)
    return (
      <DesignChecks title={title} version={design.versionId} checked={checked} reviewing={reviewing} tabs={props.tabs}>
        {null}
      </DesignChecks>
    );
  return (
    <>
      <p className="sr-only" role="status">
        {said}
      </p>
      {tried ? (
        <ContentPanel {...at} tabs={props.tabs} tried={tried} drawn={shown} onHide={() => reviewing.setPanel('none')} />
      ) : (
        <DesignChecks
          title={title}
          version={design.versionId}
          checked={checked}
          reviewing={reviewing}
          tabs={props.tabs}
        >
          <ContentSection {...at} />
        </DesignChecks>
      )}
    </>
  );
}
