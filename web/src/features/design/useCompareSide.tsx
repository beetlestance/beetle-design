/* The right panel while comparing with an earlier version, and its buttons on top: Review's comments
   and findings for the state on view, and Changes. */
import { useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { LiveWay } from '../review/compare/modes.js';
import { useBreakLook } from './breakUi/useBreakLook.js';
import { ChangesPanel } from './ChangesPanel.js';
import type { Taking } from './CompareFigure.js';
import { laidOver, writingIn } from './compareModes.js';
import { DesignPanels } from './DesignPanels.js';
import { DesignTalk } from './DesignTalk.js';
import type { ScreenDef } from './model.js';
import { PanelTabs } from './PanelTabs.js';
import type { Changes } from './useChanges.js';
import { useCheckHere } from './useChecks.js';
import { useInspect } from './useInspect.js';
import { useReviewing, type Panel, type Reviewing } from './useReviewing.js';
import { countsOf, useScoped } from './useScope.js';
import { lookOf, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const PANEL_OF = { uses: 'uses', comments: 'comments', findings: 'checks', changes: 'changes' } as const;

const tabOf = (panel: Panel) => (panel === 'checks' ? 'findings' : panel === 'changes' ? 'changes' : 'comments');

/** After takes comments as Review's page does: on the design, at its version and the state on view. */
const takingOf = (reviewing: Reviewing, onElements: (anchors: Anchor[]) => void): Taking => ({
  pin: reviewing.pin,
  marks: reviewing.marks,
  onPick: reviewing.writing.pick,
  onSelect: (id) => {
    const found = reviewing.mine.find((p) => p.comment.id === id);
    if (found) reviewing.select(found);
  },
  onElements: reviewing.writing.draft ? onElements : undefined,
});

export function useCompareSide(workspace: ReadyWorkspace, screen: ScreenDef, changes: Changes, way: LiveWay) {
  const [params, change] = useQueryChange();
  const look = lookOf(workspace.design, params, useTheme());
  const { state } = changes;
  const [elements, setElements] = useState<Anchor[]>([]);
  const reviewing = writingIn(way, useReviewing(workspace, { screen, state, run: false, look }));
  const scoped = useScoped(workspace, { screen, look }, reviewing);
  useReviewKeys({
    t: () => reviewing.toggle('comments'),
    h: () => reviewing.toggle('checks'),
    c: laidOver(way) ? undefined : reviewing.newComment,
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
  const counts = countsOf(scoped, reviewing, checked, breaks.left.length);
  const { files, list, looks } = changes;
  const tabs = (
    <PanelTabs
      tab={tabOf(reviewing.panel)}
      comments={counts.comments}
      findings={counts.tab}
      changes={files ? list.here + (looks.items?.length ?? 0) : 0}
      onTab={(tab) => reviewing.setPanel(PANEL_OF[tab])}
    />
  );
  const goneOpen = reviewing.panel === 'gone';
  return {
    open: reviewing.panel !== 'none',
    taking: takingOf(reviewing, setElements),
    /** Closes the comment box; undefined where none is open. */
    closeDraft: reviewing.writing.draft && reviewing.close,
    goneOpen,
    onGone: () => reviewing.setPanel(goneOpen ? 'comments' : 'gone'),
    talk: <DesignTalk {...{ reviewing, checked, counts }} />,
    panels: (
      <DesignPanels
        {...{ workspace, screen, checked, breaks, reviewing, scoped, inspect, tabs, elements }}
        view={{ look, state, run: false, change, visit: () => undefined }}
        changes={
          reviewing.panel === 'changes' && (
            <ChangesPanel changes={changes} tabs={tabs} onClose={() => reviewing.setPanel('none')} />
          )
        }
      />
    ),
  };
}
