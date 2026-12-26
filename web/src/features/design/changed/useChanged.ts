/* What differs on the version shown: from the named version before it, for the Changed list, and
   from each version a screen was approved at, so that the installation can say whether the approval
   carries. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useParams } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { checkDesignDiffersResponse, type DesignReviewResponse } from '@beetle-design/contracts';
import { getJson } from '../../../app/api.js';
import { earlierThan } from '../CompareButton.js';
import { filesQuery, pathOf } from '../data.js';
import { askFor, useKeptChanges } from '../results.js';
import { useDesignReview } from '../reviewData.js';
import { labelOfId } from '../versions.js';
import type { Workspace } from '../workspace.js';
import { planOf, type Plan, type Unit } from './plan.js';
import { changesSoFar, compareAll, sameState, subscribe, type Asker } from './run.js';

export interface Changed {
  /** Undefined when there is no earlier named version. */
  since:
    | {
        /** "v10". */
        label: string;
        /** By screen that differs, its states that do; a screen may differ with none. */
        screens: Map<string, Set<string>>;
        /** `screen/state` that could not be compared: neither changed nor the same. */
        unread: Set<string>;
        /** Something is still being drawn or read. */
        settling: boolean;
      }
    | undefined;
  /** What this browser knows of each screen approved at an earlier version, held against that. */
  approvals: Map<string, Verdict>;
  /** By such a screen, the states found to differ from what was approved. */
  moved: Map<string, Set<string>>;
}

export type Verdict = 'comparing' | 'same' | 'differs' | 'unread';

export const NOTHING: Changed = { since: undefined, approvals: new Map(), moved: new Map() };

/** The versions to hold the shown one against, and for which screens; `null` is every screen. */
function againstOf(workspace: Workspace, review: DesignReviewResponse | undefined) {
  const { answer, version } = workspace;
  // A variant of the design has its own versions: nothing is compared across them.
  if (workspace.direction) return { previous: undefined, pairs: [] };
  const previous = earlierThan(answer.versions, version)?.id;
  const out = new Map<string, Set<string> | null>();
  if (previous !== undefined) out.set(previous, null);
  for (const d of approvedEarlier(workspace, review)) {
    const screens = out.get(d.version);
    if (screens !== null) out.set(d.version, (screens ?? new Set()).add(d.screen));
  }
  return { previous, pairs: [...out] };
}

/** Approvals made at a version before the one shown. */
const approvedEarlier = ({ answer, version }: Workspace, review: DesignReviewResponse | undefined) =>
  (review?.decisions ?? []).filter((d) => {
    const at = answer.versions.find((v) => v.id === d.version);
    return d.decision === 'approved' && d.version !== version.id && !(at && at.seq > version.seq);
  });

function usePlans(workspace: Workspace, pairs: [string, Set<string> | null][]) {
  const { project, version, design } = workspace;
  const differs = useQueries({
    queries: pairs.map(([against]) => ({
      queryKey: ['design-differs', project, version.id, against],
      queryFn: () =>
        getJson(`${pathOf(project)}/versions/${version.id}/differs?against=${against}`, checkDesignDiffersResponse),
      staleTime: Infinity,
    })),
  });
  const files = useQueries({ queries: pairs.map(([against]) => filesQuery(project, against)) });
  const key = [
    design?.versionId,
    ...pairs.map(([id, only], i) => `${id}:${only?.size}:${differs[i]?.dataUpdatedAt}:${files[i]?.dataUpdatedAt}`),
  ].join();
  return useMemo(
    () =>
      pairs.map(([against, only], i): [string, Plan | undefined] => {
        const [found, read] = [differs[i]?.data, files[i]?.data];
        // The files on screen may still be the version's before; its plan would name the wrong one.
        if (!design || design.versionId !== version.id || !found || !read) return [against, undefined];
        const screens = found.screens.filter((s) => !only || only.has(s.screen));
        return [against, planOf(design, read.parsed.ok ? read.parsed.design : undefined, screens)];
      }),
    [key],
  );
}

const unitsOf = (plan: Plan) =>
  [...plan.screens].flatMap(([screen, s]) => [...s.states.values()].map((units) => ({ screen, units })));

/** The state on view first where it is said, then its screen, then those approved earlier, then the
    rest. */
function inOrder<T extends { screen: string; units: Unit[] }>(all: T[], viewed: Viewed, approved: string) {
  const earlier = new Set(approved.split('/'));
  const place = `${viewed.screen}/${viewed.state}`;
  const rank = ({ screen, units }: T) =>
    units[0]?.place === place ? -1 : screen === viewed.screen ? 0 : earlier.has(screen) ? 1 : 2;
  return all.sort((a, b) => rank(a) - rank(b));
}

interface Asked {
  project: string;
  plans: [string, Plan | undefined][];
  /** Every state has been loaded once. */
  ready: boolean;
  approved?: string;
  /** The state on view. */
  state?: string | undefined;
}

interface Viewed {
  screen: string;
  state: string | undefined;
}

/** Asks what is kept of every drawing wanted, and hands the rest to be drawn. `approved` is the
    screens approved earlier, joined by `/`. */
export function useDrawing(asker: Asker, { project, plans, ready, approved = '', state }: Asked) {
  const kept = useKeptChanges();
  const { screen: viewed = '' } = useParams();
  useEffect(() => {
    const all = inOrder(
      plans.flatMap(([, plan]) => (plan ? unitsOf(plan) : [])),
      { screen: viewed, state },
      approved,
    );
    askFor(
      project,
      all.flatMap(({ units }) => units.flatMap((u: Unit) => u.drawings.map((d) => d.name))),
    );
    if (ready)
      compareAll(
        all.flatMap(({ units }) => units.map((unit) => ({ project, unit, state: units }))),
        asker,
      );
  }, [asker, project, plans, ready, kept, viewed, state, approved]);
  useEffect(() => () => compareAll([], asker), [asker]);
}

function sinceOf(project: string, plan: Plan) {
  const screens = new Map<string, Set<string>>();
  const unread = new Set<string>();
  let settling = false;
  const add = (screen: string, state: string) => screens.set(screen, (screens.get(screen) ?? new Set()).add(state));
  for (const place of plan.outright) add(...(place.split('/') as [string, string]));
  for (const [screen, { changed, states }] of plan.screens) {
    if (changed && !screens.has(screen)) screens.set(screen, new Set());
    for (const [state, units] of states) {
      const same = sameState(project, units);
      if (same === false) add(screen, state);
      if (same === null) unread.add(`${screen}/${state}`);
      settling ||= same === undefined;
    }
  }
  return { screens, unread, settling };
}

function verdictOf(project: string, plan: Plan | undefined, screen: string): Verdict {
  if (!plan) return 'comparing';
  const found = plan.screens.get(screen);
  if (!found) return 'same';
  if (found.changed || [...plan.outright].some((place) => place.startsWith(`${screen}/`))) return 'differs';
  const states = [...found.states.values()].map((units) => sameState(project, units));
  if (states.includes(false)) return 'differs';
  if (states.includes(undefined)) return 'comparing';
  return states.includes(null) ? 'unread' : 'same';
}

/** The states of each screen approved earlier that differ from that version's. */
function movedSince(
  project: string,
  earlier: { screen: string; version: string }[],
  plans: [string, Plan | undefined][],
) {
  const found = new Map<string, Set<string>>();
  for (const [at, plan] of plans) {
    const mine = earlier.filter((d) => d.version === at);
    if (!plan || mine.length === 0) continue;
    const { screens } = sinceOf(project, plan);
    for (const { screen } of mine) found.set(screen, screens.get(screen) ?? new Set());
  }
  return found;
}

/** After every state has been loaded once, so that loading and comparing do not share the first
    moments. */
export const loaded = ({ combos, results }: Workspace['coverage']) => combos.every((c) => results.has(c.key));

export function useChanged(workspace: Workspace): Changed {
  const review = useDesignReview(workspace.project).data;
  const { previous, pairs } = againstOf(workspace, review);
  const plans = usePlans(workspace, pairs);
  const { coverage, project, answer, version, direction } = workspace;
  const ready = loaded(coverage);
  const earlier = direction ? [] : approvedEarlier(workspace, review);
  useDrawing('design', { project, plans, ready, approved: earlier.map((d) => d.screen).join('/') });
  const drawn = useSyncExternalStore(subscribe, changesSoFar);
  const kept = useKeptChanges();
  // Every state is gone through, so only when what is known of them may have changed.
  return useMemo(() => {
    const planFor = (at: string) => plans.find(([id]) => id === at)?.[1];
    const approvals = new Map(earlier.map((d) => [d.screen, verdictOf(project, planFor(d.version), d.screen)]));
    const moved = movedSince(project, earlier, plans);
    if (previous === undefined) return { since: undefined, approvals, moved };
    const plan = planFor(previous);
    const found = plan ? sinceOf(project, plan) : { screens: new Map(), unread: new Set<string>(), settling: true };
    return { since: { label: labelOfId(answer.versions, previous), ...found }, approvals, moved };
  }, [project, plans, previous, review, answer, version.id, direction, drawn, kept]);
}
