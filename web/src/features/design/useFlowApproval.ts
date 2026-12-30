/* Approving, in Play, everything a flow goes through that waits: its interactions, and its states, in
   one action that is asked about first and can be undone. */
import { useState } from 'react';
import type { DesignReviewResponse } from '@beetle-design/contracts';
import type { FlowLine } from '../../components/ApproveFoot.js';
import { onState } from './commentsHere.js';
import { interactionsOfFlow, walkOf } from './flowStanding.js';
import type { Item } from './interactionItems.js';
import type { Design, Flow } from './model.js';
import type { Spot } from './moves.js';
import { isUnfixed, placedIn } from './places.js';
import { useApproveParts, useDesignReview } from './reviewData.js';
import { comboKey, useProgress, type Coverage } from './useCoverage.js';
import type { ReadyWorkspace } from './workspace.js';

/** The states it goes through that are not approved, each once. */
function statesLeft(design: Design, flow: Flow, review: DesignReviewResponse | undefined): Spot[] {
  const once = new Map(walkOf(design, flow).places.map((p) => [`${p.screen}/${p.state}`, p]));
  return [...once.values()].filter((p) => review?.stateStatuses[p.screen]?.[p.state] !== 'approved');
}

/** Whether a state is known not to load, with any of its contents: it cannot be approved. */
const failing =
  (design: Design, loaded: Coverage['results']) =>
  ({ screen, state }: Spot) =>
    design.screens
      .find((s) => s.id === screen)
      ?.profiles.some((profile) => loaded.get(comboKey(screen, state, profile))?.ok === false) === true;

const openOn = (design: Design, review: DesignReviewResponse | undefined, states: readonly Spot[]) =>
  (review?.comments ?? [])
    .map((c) => placedIn(design, c))
    .filter((p) => isUnfixed(p.comment) && states.some((s) => onState(p, s.screen, s.state))).length;

/** The interactions of the flow that the last action approved with others of it: what Undo flow takes back.
    One approved by itself has an Undo of its own. */
function lastTogether(items: readonly Item[]): string[] {
  const actions = new Map<string, string[]>();
  for (const { name, approval } of items) {
    if (!approval) continue;
    const action = `${approval.decidedAt} ${approval.decidedBy}`;
    actions.set(action, [...(actions.get(action) ?? []), name]);
  }
  const together = [...actions].filter(([, names]) => names.length > 1).sort(([a], [b]) => b.localeCompare(a));
  return together[0]?.[1] ?? [];
}

/** By screen, as a request names them. */
function byScreen(states: readonly Spot[]) {
  const out = new Map<string, string[]>();
  for (const { screen, state } of states) out.set(screen, [...(out.get(screen) ?? []), state]);
  return [...out].map(([screen, states]) => ({ screen, states }));
}

interface Asked {
  /** The flow played, where it can be walked and approved. */
  flow: Flow | undefined;
  items: readonly Item[];
}

export function useFlowApproval({ project, design, direction, coverage }: ReadyWorkspace, { flow, items }: Asked) {
  const review = useDesignReview(project, direction?.id).data;
  const loaded = useProgress(coverage).results;
  const write = useApproveParts(project);
  const [asking, setAsking] = useState<string>();
  if (!flow || !review || items.length === 0) return undefined;
  const names = interactionsOfFlow(design, flow);
  const mine = items.filter((i) => names.has(i.name));
  const waiting = mine.filter((i) => !i.approved);
  const left = statesLeft(design, flow, review);
  const fails = failing(design, loaded);
  const states = left.filter((s) => !fails(s));
  const count = waiting.length + states.length;
  const undoes = lastTogether(mine);
  const parts = { components: [], pages: [] };
  const undo = () => write.mutate({ ...parts, interactions: undoes, version: null });
  const save = () => {
    setAsking(undefined);
    const interactions = waiting.map((i) => i.name);
    write.mutate({ ...parts, interactions, version: design.versionId, states: byScreen(states) });
  };
  const lineOf = (): FlowLine | undefined => {
    const off = write.isPending;
    if (count > 0)
      return { said: `${count} waiting in this flow`, act: 'Approve flow', off, onAct: () => setAsking(flow.id) };
    if (left.length > 0 || mine.length === 0) return undefined;
    return { said: 'Flow approved', off, ...(undoes.length > 0 && { act: 'Undo flow', onAct: undo }) };
  };
  return {
    line: lineOf(),
    /** The states Approve flow would approve, by `screen/state`. */
    waits: new Set(states.map((s) => `${s.screen}/${s.state}`)),
    error: write.error?.message,
    /** What is asked before it is saved. */
    asked:
      asking === flow.id && count > 0
        ? {
            name: flow.name,
            interactions: waiting.length,
            states: states.length,
            open: waiting.reduce((n, i) => n + i.open, 0) + openOn(design, review, states),
          }
        : undefined,
    save,
    cancel: () => setAsking(undefined),
  };
}
