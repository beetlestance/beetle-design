import { analyse } from './analysis.js';
/* Which combinations load: every screen × state × claimed profile of a version, one after another. Each
   is put together as the frame's runtime does to draw it (frame/render.ts), without the styles and
   the layout, so it needs no frame and no second copy of the design. A version never changes, so its
   results are kept with the design and by the installation (results.ts). */
import { rememberFailures } from './coverageSummary.js';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { FrameResult } from './LiveFrame.js';
import { type Design, type ScreenDef, type StateDef } from './model.js';
import { quiet } from './quiet.js';
import { askFor, isKnown, keptUnder, useKeptChanges } from './results.js';
import { stampOf } from './stamp.js';

export interface Combination {
  key: string;
  screen: ScreenDef;
  state: StateDef;
  profile: string;
}

export const comboKey = (screen: string, state: string, profile: string) => `${screen}/${state}|${profile}`;

export function combinationsOf(design: Design): Combination[] {
  return design.screens.flatMap((screen) =>
    screen.states.flatMap((state) =>
      screen.profiles.map((profile) => ({ key: comboKey(screen.id, state.id, profile), screen, state, profile })),
    ),
  );
}

type Loaded = Pick<ReadonlyMap<string, FrameResult>, 'get' | 'size'>;

const none: Loaded = new Map();
/** Answers are published together, at most this often: only Checks needs intermediate successes. */
const PUBLISH_MS = 100;

/** A version's answers: all there are, and those the views have been told of. */
interface Answers {
  all: Map<string, { index: number; result: FrameResult }>;
  listeners: Set<() => void>;
  shown: Loaded;
  status: string;
  restart: number;
  failures: Loaded;
  failed: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}

// The parsed version owns its answers. Leaving the cache releases both together.
const store = new WeakMap<Design, Answers>();
function answersOf(design: Design): Answers {
  const found: Answers = store.get(design) ?? {
    all: new Map(),
    shown: none,
    status: '',
    restart: 0,
    failures: none,
    failed: false,
    timer: undefined,
    listeners: new Set(),
  };
  store.set(design, found);
  return found;
}

function publish(answers: Answers) {
  clearTimeout(answers.timer);
  answers.timer = undefined;
  // Answers are append-only. An older React snapshot must never see a later entry.
  const { all } = answers;
  const size = all.size;
  const get = (key: string) => {
    const entry = all.get(key);
    return entry && entry.index < size ? entry.result : undefined;
  };
  answers.shown = { size, get };
  if (answers.failed) answers.failures = answers.shown;
  answers.failed = false;
  for (const changed of answers.listeners) changed();
}

/** Said at once when asked to; a failure closes an approval, so it is not held back either. */
function record(answers: Answers, key: string, result: FrameResult, now: boolean) {
  if (answers.all.has(key)) return;
  answers.all.set(key, { index: answers.all.size, result });
  answers.failed ||= !result.ok;
  if (now || !result.ok) publish(answers);
  else answers.timer ??= setTimeout(() => publish(answers), PUBLISH_MS);
}

/** Under a name that changes with what the screen is made of and with the runtime (stamp.ts). */
const nameOf = (design: Design, { screen, state, profile }: Combination) =>
  ['c', stampOf(design, screen, profile), state.id, 'load'].join('|');

function takeUp(design: Design, answers: Answers, combos: readonly Combination[]) {
  const { project } = design;
  if (project === undefined) return;
  const open = combos.filter((c) => !answers.all.has(c.key));
  askFor(
    project,
    open.map((c) => nameOf(design, c)),
  );
  let found = false;
  for (const combo of open) {
    const kept = keptUnder(project, nameOf(design, combo))?.result as
      { loads: boolean; reason: string | null } | undefined;
    if (!kept) continue;
    answers.all.set(combo.key, { index: answers.all.size, result: { ok: kept.loads, reason: kept.reason, ms: 0 } });
    answers.failed ||= !kept.loads;
    found = true;
  }
  if (found) publish(answers);
}

/** Whether a combination is to be drawn: not answered, and known not to have been before. */
const toDraw = (design: Design, answers: Answers, combo: Combination) =>
  !answers.all.has(combo.key) && (design.project === undefined || isKnown(design.project, nameOf(design, combo)));

function status(answers: Answers, message: string) {
  if (answers.status === message) return;
  answers.status = message;
  for (const changed of answers.listeners) changed();
}

// Accept only the complete set of load answers for this screen and profile.
async function openScreen(design: Design, answers: Answers, combo: Combination, signal: AbortSignal, total: number) {
  await quiet(undefined, signal);
  const { screen, profile } = combo;
  const { results } = await analyse(design, { kind: 'coverage', screen: screen.id, profile }, signal);
  if (signal.aborted) return;
  const byName = new Map(results.map((r) => [r.name, r.result]));
  const opened = screen.states.map((state) => {
    const key = comboKey(screen.id, state.id, profile);
    const result = byName.get(nameOf(design, { screen, state, profile, key }));
    if (!result || !('loads' in result)) throw new Error('Missing coverage');
    return { key, ok: result.loads, reason: result.reason };
  });
  for (const { key, ok, reason } of opened) record(answers, key, { ok, reason, ms: 0 }, answers.all.size + 1 >= total);
}

async function pass(design: Design, answers: Answers, combos: Combination[], signal: AbortSignal) {
  const attempted = new Set<string>();
  const failed = new Set<string>();
  for (const combo of combos) {
    if (signal.aborted) return failed;
    const group = combo.screen.id + '|' + combo.profile;
    if (attempted.has(group) || !toDraw(design, answers, combo)) continue;
    attempted.add(group);
    try {
      await openScreen(design, answers, combo, signal, combos.length);
    } catch {
      if (!signal.aborted) failed.add(combo.screen.title);
    }
  }
  return failed;
}

function Pass({ design, source }: { design: Design; source: Source }) {
  const answers = answersOf(design);
  const { combos } = source;
  const kept = useKeptChanges(design.project, 'coverage');
  const restart = useSyncExternalStore(source.subscribe, source.restart);
  useEffect(() => {
    takeUp(design, answers, combos);
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof setTimeout> | undefined;
    async function attempt(remaining: number) {
      // The words stay while it tries again, and the button beside them keeps the focus.
      status(answers, answers.status && 'Retrying…');
      const failed = await pass(design, answers, combos, signal);
      if (signal.aborted) return;
      if (!failed.size) {
        status(answers, '');
        return;
      }
      const screens = failed.size === 1 ? [...failed][0] : `${failed.size} screens`;
      if (!remaining) {
        status(answers, `Could not open ${screens}.`);
        return;
      }
      status(answers, `Retrying ${screens}…`);
      retry = setTimeout(() => void attempt(remaining - 1), remaining === 2 ? 2000 : 4000);
    }
    void attempt(2);
    return () => {
      clearTimeout(retry);
      controller.abort();
    };
  }, [design, answers, combos, kept, restart]);
  return null;
}

export interface Coverage {
  results: Loaded;
  combos: Combination[];
}

type Source = ReturnType<typeof sourceOf>;

function sourceOf(design?: Design) {
  const answers = design && answersOf(design);
  return {
    combos: design ? combinationsOf(design) : [],
    subscribe(changed: () => void) {
      answers?.listeners.add(changed);
      return () => {
        answers?.listeners.delete(changed);
      };
    },
    read: () => answers?.shown ?? none,
    status: () => answers?.status ?? '',
    restart: () => answers?.restart ?? 0,
    retry() {
      if (!answers) return;
      answers.restart++;
      for (const changed of answers.listeners) changed();
    },
    failures: () => answers?.failures ?? none,
  };
}

export const noCoverage = { ...sourceOf(), runner: null };

export const useLoaded = (source: Source) =>
  useSyncExternalStore(source.subscribe, () => source.read().size === source.combos.length);

export const useFailures = (source: Source) => useSyncExternalStore(source.subscribe, source.failures);

export const useFailed = (source: Source, key: string) =>
  useSyncExternalStore(source.subscribe, () => source.read().get(key)?.ok === false);

export function useProgress(source: Source): Coverage {
  const results = useSyncExternalStore(source.subscribe, source.read);
  return { results, combos: source.combos };
}

function Run({ design, source }: { design: Design; source: Source }) {
  const complete = useLoaded(source);
  useEffect(() => {
    if (!complete || !design.versionId) return;
    const results = source.read();
    const failures = new Set(
      source.combos.filter((c) => results.get(c.key)?.ok === false).map((c) => `${c.screen.id}/${c.state.id}`),
    );
    rememberFailures(design.versionId, failures.size);
  }, [design, source, complete]);
  return complete ? null : <Pass design={design} source={source} />;
}

/** Views select from a stable source. Publishing progress never re-renders the route. */
export function useCoverage(design: Design | undefined, painted: boolean) {
  const source = useMemo(() => sourceOf(design), [design]);
  return useMemo(
    () => ({
      ...source,
      runner: painted && design ? <Run key={design.versionId} design={design} source={source} /> : null,
    }),
    [source, painted, design],
  );
}

export type CoverageSource = ReturnType<typeof useCoverage>;
