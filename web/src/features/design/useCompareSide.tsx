/* The right panel while comparing with an earlier version, and its buttons on top: Review's comments
   and findings for the state on view, and Changes. */
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useBreakLook } from './breakUi/useBreakLook.js';
import { ChangesPanel } from './ChangesPanel.js';
import { DesignPanels } from './DesignPanels.js';
import { DesignTalk } from './DesignTalk.js';
import type { ScreenDef } from './model.js';
import { PanelTabs } from './PanelTabs.js';
import type { Changes } from './useChanges.js';
import { findingsCount, useCheckHere } from './useChecks.js';
import { useInspect } from './useInspect.js';
import { useReviewing, type Panel } from './useReviewing.js';
import { countsOf, useScoped } from './useScope.js';
import { lookOf, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const PANEL_OF = { uses: 'uses', comments: 'comments', findings: 'checks', changes: 'changes' } as const;

const tabOf = (panel: Panel) => (panel === 'checks' ? 'findings' : panel === 'changes' ? 'changes' : 'comments');

export function useCompareSide(workspace: ReadyWorkspace, screen: ScreenDef, changes: Changes) {
  const [params, change] = useQueryChange();
  const look = lookOf(workspace.design, params, useTheme());
  const { state } = changes;
  const reviewing = useReviewing(workspace, { screen, state, run: false, look });
  const scoped = useScoped(workspace, { screen, look }, reviewing);
  useReviewKeys({
    t: () => reviewing.toggle('comments'),
    h: () => reviewing.toggle('checks'),
    a: scoped.approve,
  });
  // Nothing is inspected while comparing.
  const inspect = useInspect({ place: `${screen.id}/${state.id}`, on: false, leave: () => undefined });
  const breaks = useBreakLook(workspace, screen, { ...look, state, marked: false });
  const checked = useCheckHere(
    workspace,
    { screen, state, profile: look.profile.id, skin: look.skin.id },
    look.viewport,
  );
  const counts = countsOf(scoped, reviewing, findingsCount(checked), breaks.left.length);
  const { files, list, looks } = changes;
  const tabs = (
    <PanelTabs
      tab={tabOf(reviewing.panel)}
      comments={counts.comments}
      findings={counts.findings}
      changes={files ? list.here + (looks.items?.length ?? 0) : 0}
      onTab={(tab) => reviewing.setPanel(PANEL_OF[tab])}
    />
  );
  const goneOpen = reviewing.panel === 'gone';
  return {
    open: reviewing.panel !== 'none',
    goneOpen,
    onGone: () => reviewing.setPanel(goneOpen ? 'comments' : 'gone'),
    talk: <DesignTalk {...{ reviewing, checked, counts }} />,
    panels: (
      <DesignPanels
        {...{ workspace, screen, checked, breaks, reviewing, scoped, inspect, tabs }}
        elements={[]}
        view={{ look, state, change, visit: () => undefined }}
        changes={
          reviewing.panel === 'changes' && (
            <ChangesPanel changes={changes} tabs={tabs} onClose={() => reviewing.setPanel('none')} />
          )
        }
      />
    ),
  };
}
