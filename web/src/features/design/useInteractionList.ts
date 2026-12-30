/* What the side panel has of Play's interactions: the Screens list while no flow is played, and the
   marks the flows and their steps go by. */
import { useMemo } from 'react';
import type { Choice } from '../../components/screenRows.js';
import type { Marks } from './flowStanding.js';
import { interactionRows, interactionSteps, shownOf } from './interactionRows.js';
import { useInteractions } from './useInteractions.js';
import type { Play } from './usePlay.js';
import type { ReadyWorkspace } from './workspace.js';

/** Undefined outside Play and while a flow is played, when the list is of states. */
export function useInteractionList(workspace: ReadyWorkspace, play: Play | undefined) {
  const { items, waiting } = useInteractions(workspace, play !== undefined && !play.flow);
  if (!play || play.flow) return undefined;
  const { picked, tried, pickRow, pickScreen } = play;
  const screens = interactionRows({
    design: workspace.design,
    variant: workspace.direction !== undefined,
    items,
    picked,
    tried,
    here: play.here,
    onRow: pickRow,
    onScreen: pickScreen,
  });
  return {
    screens,
    waiting,
    steps: (choice: Choice, query: string) => interactionSteps(screens, { picked: picked?.name, choice, query }),
  };
}

/** Undefined until the interactions are read. */
export function useStepMarks(workspace: ReadyWorkspace): Marks | undefined {
  const { items, waiting } = useInteractions(workspace, workspace.design.flows.length > 0);
  const known = waiting === undefined;
  return useMemo(
    () => (known ? new Map(items.map((i) => [i.name, shownOf(i, false).mark])) : undefined),
    [items, known],
  );
}
