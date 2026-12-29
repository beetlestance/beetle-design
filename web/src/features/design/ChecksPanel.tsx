/* Review's Findings panel: what the checks found on the combination on view or, for the whole screen,
   how many each state has, with the screen's Break UI on both. A finding of Break UI that is open takes the panel. */
import { useRef, useState, type ReactNode } from 'react';
import { BreakPart } from './breakUi/BreakPart.js';
import { FindingView } from './breakUi/FindingView.js';
import { findingLink } from './breakUi/link.js';
import type { BreakLook } from './breakUi/useBreakLook.js';
import { pageOf } from './breaking/store.js';
import type { Finding } from './breaking/findings.js';
import { DesignChecks, FindingsPanel } from './DesignChecks.js';
import type { ReviewView } from './DesignReview.js';
import { stateName, type ScreenDef } from './model.js';
import type { CheckedHere } from './useChecks.js';
import { ScreenFindings } from './ScreenFindings.js';
import type { Reviewing } from './useReviewing.js';
import type { Scoped } from './useScope.js';
import type { ReadyWorkspace } from './workspace.js';

export function ChecksPanel(props: {
  workspace: ReadyWorkspace;
  view: Pick<ReviewView, 'look' | 'state' | 'change'>;
  screen: ScreenDef;
  checked: CheckedHere;
  breaks: BreakLook;
  reviewing: Reviewing;
  scoped: Scoped;
  tabs: ReactNode;
}) {
  const { workspace, view, screen, checked, breaks, reviewing, scoped, tabs } = props;
  const { design, project } = workspace;
  const [said, say] = useState('');
  const focus = useRef<string>(undefined);
  const title = `${screen.title} · ${stateName(view.state.id)}`;
  const open = (finding: Finding | undefined) =>
    view.change(findingLink(design, finding, finding && pageOf(design, screen, finding)));
  const frame = { tabs, scope: scoped.tabs, onHide: () => reviewing.setPanel('none') };
  const { look } = view;
  const seen = { skin: look.skin.id, viewport: look.viewport.id, profile: look.profile.id };
  return (
    <>
      <p className="sr-only" role="status">
        {said}
      </p>
      {breaks.opened ? (
        <FindingsPanel {...frame}>
          <FindingView
            asked={{ project, design, screen, finding: breaks.opened, look: seen }}
            breaks={breaks}
            focus={focus}
            onOpen={open}
            say={say}
          />
        </FindingsPanel>
      ) : scoped.whole ? (
        <FindingsPanel {...frame}>
          <div className="pn-case">
            <h2>{screen.title}</h2>
          </div>
          <BreakPart at={{ design, screen, focus, onOpen: open }} breaks={breaks} />
          <ScreenFindings
            found={scoped.findings}
            reviewing={reviewing}
            onState={(state) => view.change({ state, scope: undefined, finding: undefined })}
          />
        </FindingsPanel>
      ) : (
        <DesignChecks
          {...{ title, checked, reviewing, frame }}
          version={design.versionId}
          // Break UI is the design's own: a direction has its checks alone.
          below={
            workspace.direction ? null : (
              <BreakPart at={{ design, screen, focus, onOpen: open }} breaks={breaks} onState />
            )
          }
        />
      )}
    </>
  );
}
