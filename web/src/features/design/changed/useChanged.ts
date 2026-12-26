/* What differs on the version shown: from the named version before it, for the Changed list, and
   from each version a state was approved at, so that the installation can say whether the approval
   carries. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { checkDesignDiffersResponse, type DesignReviewResponse } from '@beetle-design/contracts';
import { getJson } from '../../../app/api.js';
import { earlierThan } from '../CompareButton.js';
import { filesQuery, pathOf } from '../data.js';
import { defaultState } from '../places-named.js';
import { askFor, useKeptChanges } from '../results.js';
import { useDesignReview } from '../reviewData.js';
import { labelOfId } from '../versions.js';
import type { Workspace } from '../workspace.js';
import { useChangedComponents } from './components.js';
import { planOf, type Plan, type Unit } from './plan.js';
import { changesSoFar, compareAll, sameAmong, subscribe, takenIn, type Asker } from './run.js';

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
        /** The `screen/state` still being compared. */
        waiting: Set<string>;
        /** The components that differ; undefined while the versions are being read. */
        components: ReadonlySet<string> | undefined;
      }
    | undefined;
  /** What this browser knows of each `screen/state` approved at an earlier version, held against
      that. */
  approvals: Map<string, Verdict>;
}

export type Verdict = 'comparing' | 'same' | 'differs' | 'unread';

export const NOTHING: Changed = { since: undefined, approvals: new Map() };

/** Index the effective decisions once, preferring an individual state over its whole screen. */
function approvedEarlier({ design, answer, version, direction }: Workspace, review: DesignReviewResponse | undefined) {
  if (!design || !review || direction) return [];
  const decisions = new Map<string, DesignReviewResponse['decisions'][number]>();
  for (const d of review.decisions) {
    const key = d.screen + '/' + (d.state ?? '');
    if (!decisions.has(key)) decisions.set(key, d);
  }
  const seq = new Map(answer.versions.map((v) => [v.id, v.seq]));
  return design.screens.flatMap((screen) =>
    screen.states.flatMap((state) => {
      const d = decisions.get(screen.id + '/' + state.id) ?? decisions.get(screen.id + '/');
      if (!d || d.decision !== 'approved' || d.version === version.id || (seq.get(d.version) ?? 0) > version.seq)
        return [];
      return [{ screen: screen.id, state: state.id, version: d.version }];
    }),
  );
}

type Earlier = ReturnType<typeof approvedEarlier>;
type Pair = [string, Earlier | null];

/** Keep the last named version for Changed and work through older approvals one version at a time. */
function nextPairs(previous: string | undefined, earlier: Earlier, done: History, viewed: string | undefined) {
  const pairs: Pair[] = previous ? [[previous, null]] : [];
  const waiting = earlier.filter(
    (d) =>
      d.version !== previous &&
      !done.deferred.has(d.version) &&
      done.answers.get(d.screen + '/' + d.state)?.version !== d.version,
  );
  const next = waiting.find((d) => d.screen === viewed) ?? waiting[0];
  if (next) pairs.push([next.version, waiting.filter((d) => d.version === next.version)]);
  return pairs;
}

const RETRY_MS = 30_000;
const retryRead = (query: { state: { status: string } }) => (query.state.status === 'error' ? RETRY_MS : false);

function usePlans(workspace: Workspace, pairs: Pair[]) {
  const { project, version, design } = workspace;
  const differs = useQueries({
    queries: pairs.map(([against]) => ({
      queryKey: ['design-differs', project, version.id, against],
      enabled: design?.versionId === version.id,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getJson(
          `${pathOf(project)}/versions/${version.id}/differs?against=${against}&states=1`,
          checkDesignDiffersResponse,
          signal,
        ),
      staleTime: Infinity,
      refetchInterval: retryRead,
    })),
  });
  const changes = pairs.map(([, only], i) =>
    differs[i]?.data?.screens.filter((s) => !only || only.some((d) => d.screen === s.screen)),
  );
  const files = useQueries({
    queries: pairs.map(([id], i) => ({
      ...filesQuery(project, id),
      refetchInterval: retryRead,
      enabled: design?.versionId === version.id && Boolean(changes[i]?.length),
    })),
  });
  function build(
    screens: (typeof changes)[number],
    parsed: NonNullable<(typeof files)[number]['data']>['parsed'] | undefined,
    only: Earlier | null,
  ) {
    if (!design || design.versionId !== version.id || !screens) return undefined;
    const before = parsed?.ok ? parsed.design : undefined;
    if (screens.length && !before) return undefined;
    // Only the previous named version needs every state. An older approval
    // must not enqueue the rest of its screen for that historical version.
    const places = only && new Set(only.map((d) => d.screen + '/' + d.state));
    return planOf(design, before, screens, places);
  }
  const key = JSON.stringify([
    project,
    design?.versionId,
    version.id,
    ...pairs.map(([id, only], i) => [
      id,
      only,
      differs[i]?.dataUpdatedAt,
      files[i]?.dataUpdatedAt,
      differs[i]?.isError,
      files[i]?.isError,
    ]),
  ]);
  return useMemo(() => {
    const failed = new Set<string>();
    const plans = pairs.map(([against, only], i): [string, Plan | undefined] => {
      const screens = changes[i];
      const read = files[i];
      if (!read) return [against, undefined];
      const parsed = read.data?.parsed;
      if (differs[i]?.isError || (screens?.length && (read.isError || parsed?.ok === false))) failed.add(against);
      return [against, build(screens, parsed, only)];
    });
    return { plans, failed };
  }, [key, design]);
}

const unitsOf = (plan: Plan) =>
  [...plan.screens].flatMap(([screen, s]) => [...s.states.values()].flat().map((units) => ({ screen, units })));

/** The state on view first where it is said, then its screen, then those approved earlier, then the
    rest. */
function inOrder<T extends { screen: string; units: Unit[] }>(all: T[], viewed: Viewed, approved: string) {
  const earlier = new Set(approved.split('/'));
  const place = `${viewed.screen}/${viewed.state}`;
  const rank = ({ screen, units }: T) =>
    units[0]?.place === place ? -1 : screen === viewed.screen ? 0 : earlier.has(screen) ? 1 : 2;
  return all.map((item) => ({ ...item, priority: rank(item) })).sort((a, b) => a.priority - b.priority);
}

interface Asked {
  project: string;
  plans: [string, Plan | undefined][];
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
export function useDrawing(asker: Asker, { project, plans, approved = '', state }: Asked) {
  const kept = useKeptChanges(project, 'comparison');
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
    compareAll(
      all.flatMap(({ units, priority }) => units.map((unit) => ({ project, unit, state: units, priority }))),
      asker,
    );
  }, [asker, project, plans, kept, viewed, state, approved]);
  useEffect(() => () => compareAll([], asker), [asker]);
}

/** Before the earlier version is read. */
const NOT_READ = {
  screens: new Map<string, Set<string>>(),
  unread: new Set<string>(),
  waiting: new Set<string>(),
  settling: true,
};

function sinceOf(project: string, plan: Plan) {
  const screens = new Map<string, Set<string>>();
  const unread = new Set<string>();
  const waiting = new Set<string>();
  const add = (screen: string, state: string) => screens.set(screen, (screens.get(screen) ?? new Set()).add(state));
  for (const place of plan.outright) add(...(place.split('/') as [string, string]));
  const taken = takenIn(project, plan);
  for (const [screen, { reshaped, lost, states }] of plan.screens) {
    const changed = reshaped || lost.some((place) => !taken.has(place));
    if (changed && !screens.has(screen)) screens.set(screen, new Set());
    for (const [state, against] of states) {
      const same = sameAmong(project, against);
      if (same === false) add(screen, state);
      if (same === null) unread.add(`${screen}/${state}`);
      if (same === undefined) waiting.add(`${screen}/${state}`);
    }
  }
  return { screens, unread, waiting, settling: waiting.size > 0 };
}

function verdictOf(project: string, plan: Plan | undefined, screen: string, state: string): Verdict {
  if (!plan) return 'comparing';
  const found = plan.screens.get(screen);
  if (!found) return 'same';
  if (found.reshaped || plan.outright.has(`${screen}/${state}`)) return 'differs';
  const against = found.states.get(state);
  if (!against) return 'same';
  const same = sameAmong(project, against);
  if (same === false) return 'differs';
  if (same === undefined) return 'comparing';
  return same === null ? 'unread' : 'same';
}

/** Keep one verdict per place, valid only for the version it was approved at. */
interface History {
  answers: Map<string, { version: string; verdict: Verdict }>;
  deferred: Set<string>;
}
const empty: History = { answers: new Map(), deferred: new Set() };

export function useChanged(workspace: Workspace): Changed {
  const review = useDesignReview(workspace.project).data;
  const { project, answer, version, direction, design } = workspace;
  const { screen } = useParams();
  const previous = direction ? undefined : earlierThan(answer.versions, version)?.id;
  const earlier = useMemo(() => approvedEarlier(workspace, review), [design, answer, version.id, direction, review]);
  const key = JSON.stringify([project, version.id]);
  const [history, setHistory] = useState({ key, done: empty });
  const done = history.key === key ? history.done : empty;
  // A failed historical read must not block other versions or become a decision.
  const retry = done.deferred.size > 0;
  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(
      () => setHistory((old) => (old.key === key ? { key, done: { ...old.done, deferred: new Set() } } : old)),
      RETRY_MS,
    );
    return () => clearTimeout(timer);
  }, [key, retry]);
  const pairs = useMemo(() => nextPairs(previous, earlier, done, screen), [previous, earlier, done, screen]);
  const { plans, failed } = usePlans(workspace, pairs);
  const [params] = useSearchParams();
  const viewed = design?.screens.find((s) => s.id === screen);
  const state = viewed && (viewed.states.find((s) => s.id === params.get('state')) ?? defaultState(viewed)).id;
  useDrawing('design', { project, plans, state, approved: earlier.map((d) => d.screen).join('/') });
  const components = useChangedComponents(workspace, previous);
  const drawn = useSyncExternalStore(subscribe, changesSoFar);
  const kept = useKeptChanges(project, 'comparison');
  const approvals = useMemo(() => {
    const answers = new Map<string, Verdict>();
    const active = new Map(plans);
    for (const d of earlier) {
      const place = d.screen + '/' + d.state;
      const saved = done.answers.get(place);
      const verdict =
        saved?.version === d.version ? saved.verdict : verdictOf(project, active.get(d.version), d.screen, d.state);
      answers.set(place, verdict);
    }
    return answers;
  }, [done, plans, earlier, project, drawn, kept]);
  useEffect(() => {
    const next = plans.find(([id]) => id !== previous);
    if (!next) return;
    const [id, plan] = next;
    if (!plan) {
      if (failed.has(id)) setHistory({ key, done: { ...done, deferred: new Set(done.deferred).add(id) } });
      return;
    }
    const batch = earlier.filter((d) => d.version === id);
    if (batch.some((d) => approvals.get(d.screen + '/' + d.state) === 'comparing')) return;
    const answers = new Map(done.answers);
    for (const d of batch) {
      const place = d.screen + '/' + d.state;
      const verdict = approvals.get(place);
      if (!verdict) return;
      answers.set(place, { version: id, verdict });
    }
    setHistory({ key, done: { ...done, answers } });
  }, [approvals, earlier, plans, failed, previous, key, done]);
  return useMemo(() => {
    if (previous === undefined) return { since: undefined, approvals };
    const plan = plans.find(([id]) => id === previous)?.[1];
    const found = plan ? sinceOf(project, plan) : NOT_READ;
    return { since: { label: labelOfId(answer.versions, previous), ...found, components }, approvals };
  }, [approvals, previous, plans, project, answer, components, drawn, kept]);
}
