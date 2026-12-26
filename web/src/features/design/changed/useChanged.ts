/* What differs on the version shown: from the named version before it, for the Changed list, and
   from each version a screen was approved at, so that the installation can say whether the approval
   carries. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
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
import { changesSoFar, compareAll, sameState, subscribe } from './run.js';

export interface Changed {
  /** Undefined when there is no earlier named version. */
  since:
    | {
        /** "v10". */
        label: string;
        /** By screen that differs, its states that do; a screen may differ with none. */
        screens: Map<string, Set<string>>;
        /** Something is still being drawn or read. */
        settling: boolean;
      }
    | undefined;
  /** Screens not yet settled against some version they are held to. */
  comparing: Set<string>;
}

export const NOTHING: Changed = { since: undefined, comparing: new Set() };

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

/** Asks what is kept of every drawing wanted, and hands the rest to be drawn. */
function useDrawing(project: string, plans: [string, Plan | undefined][], ready: boolean) {
  const kept = useKeptChanges();
  useEffect(() => {
    const all = plans.flatMap(([, plan]) => (plan ? unitsOf(plan) : []));
    askFor(
      project,
      all.flatMap(({ units }) => units.flatMap((u: Unit) => u.drawings.map((d) => d.name))),
    );
    if (ready) compareAll(all.flatMap(({ units }) => units.map((unit) => ({ project, unit, state: units }))));
  }, [project, plans, ready, kept]);
  useEffect(() => () => compareAll([]), []);
}

function sinceOf(project: string, plan: Plan) {
  const screens = new Map<string, Set<string>>();
  let settling = false;
  const add = (screen: string, state: string) => screens.set(screen, (screens.get(screen) ?? new Set()).add(state));
  for (const place of plan.outright) add(...(place.split('/') as [string, string]));
  for (const [screen, { changed, states }] of plan.screens) {
    if (changed && !screens.has(screen)) screens.set(screen, new Set());
    for (const [state, units] of states) {
      const same = sameState(project, units);
      if (same === false) add(screen, state);
      settling ||= same === undefined;
    }
  }
  return { screens, settling };
}

export function useChanged(workspace: Workspace): Changed {
  const review = useDesignReview(workspace.project).data;
  const { previous, pairs } = againstOf(workspace, review);
  const plans = usePlans(workspace, pairs);
  const { coverage, project } = workspace;
  // After every state has been loaded once, so the two do not share the first moments.
  const ready = coverage.combos.every((c) => coverage.results.has(c.key));
  useDrawing(project, plans, ready);
  useSyncExternalStore(subscribe, changesSoFar);
  useKeptChanges();
  const comparing = new Set(
    plans.flatMap(([, plan]) =>
      plan
        ? unitsOf(plan).flatMap(({ screen, units }) => (sameState(project, units) === undefined ? [screen] : []))
        : [],
    ),
  );
  if (previous === undefined) return { since: undefined, comparing };
  const plan = plans.find(([id]) => id === previous)?.[1];
  const found = plan ? sinceOf(project, plan) : { screens: new Map<string, Set<string>>(), settling: true };
  return { since: { label: labelOfId(workspace.answer.versions, previous), ...found }, comparing };
}
