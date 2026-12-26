/* Which combinations load: every screen × state × claimed profile of a version, one after another. Each
   is put together as the frame's runtime does to draw it (frame/render.ts), without the styles and
   the layout, so it needs no frame and no second copy of the design. A version never changes, so its
   results are kept with the design and by the installation (results.ts). */
import { rememberFailures } from './coverageSummary.js';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { unstamp } from '../../../frame/expand.js';
import { analyse } from './structure.js';
import { count, yieldWork } from './background.js';
import { openTargets } from '../../../frame/address.js';
import { reasonOf, NO_TARGET } from '../../../frame/render.js';
import { thisBrowser } from '../../app/browser.js';
import type { FrameResult } from './LiveFrame.js';
import { parseComponent, parseMarkup } from './markup.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';
import { quiet } from './quiet.js';
import { askFor, isKnown, keep, keptUnder, useKeptChanges } from './results.js';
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
  failures: Loaded;
  failed: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}

// The parsed version owns its answers. Leaving the cache releases both together.
const store = new WeakMap<Design, Answers>();
function answersOf(design: Design): Answers {
  const found = store.get(design) ?? {
    all: new Map(),
    shown: none,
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

/** The longest reason the installation keeps. */
const REASON_MAX = 500;

/** A failure of the reading itself says nothing of the design, so it is not kept. */
function keepLoad(design: Design, combo: Combination, { ok, reason }: FrameResult) {
  if (design.project === undefined || reason?.startsWith('the runtime failed')) return;
  const result = { loads: ok, reason: reason?.slice(0, REASON_MAX) ?? null, findings: [], dropped: 0 };
  keep(design.project, nameOf(design, combo), { browser: thisBrowser, result });
}

/** Takes up what was kept of these, asking for what has not been asked for. */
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

/** Answers why a combination does not load, or null. A screen is put together once for a profile:
    what a state adds is only the element it opens. Only one screen's pages are held. */
// Kept locally for this exact parsed design only. Older saved Coverage
// results and the DOM fallback still get a full Formatting scan.
const clean = new WeakMap<Design, Set<string>>();
export const cleanText = (design: Design, key: string) => clean.get(design)?.has(key) === true;
interface PageIndex {
  cleanText?: boolean;
  targets: ReadonlySet<string>;
  reason: string | null;
}
const loadFailure = (page: PageIndex, open: string | null) =>
  page.reason ?? (open === null || page.targets.has(open) ? null : NO_TARGET(open));
function loadReasons(design: Design) {
  let held: { screen: string; pages: Map<string, PageIndex> } | undefined;
  return async ({ screen, state, profile, key }: Combination, signal: AbortSignal) => {
    const drawing = drawingOf(design, { screen, state, profile, skin: design.file.skins[0]?.id ?? '' });
    if (!drawing.ok) return drawing.reason;
    const { payload } = drawing;
    if (held?.screen !== screen.id) held = { screen: screen.id, pages: new Map() };
    let page = held.pages.get(profile);
    if (!page) {
      const report = await analyse(payload, signal);
      signal.throwIfAborted();
      if (report) {
        page = report;
        count('coverage worker');
      } else {
        const start = performance.now();
        const root = parseMarkup(payload.screen);
        unstamp(root);
        const reason = reasonOf({ ...payload, open: null, key: 0 }, root, parseComponent);
        page = { targets: openTargets(root, payload.screenPath), reason };
        count('coverage DOM', performance.now() - start);
      }
      held.pages.set(profile, page);
    }
    if (page.cleanText) {
      const keys = clean.get(design) ?? new Set<string>();
      keys.add(key);
      clean.set(design, keys);
    }
    return loadFailure(page, payload.open);
  };
}

// Bound main-thread work per turn. Nearby states can share the parsed page without a
// React commit and a fresh timer for each one.
function Pass({ design, combos }: { design: Design; combos: Combination[] }) {
  const answers = answersOf(design);
  const kept = useKeptChanges(design.project, 'coverage');
  const loadReason = useMemo(() => loadReasons(design), [design]);
  useEffect(() => {
    takeUp(design, answers, combos);
    const controller = new AbortController();
    const { signal } = controller;
    async function pass() {
      let until = 0;
      for (const combo of combos) {
        if (performance.now() >= until) {
          await yieldWork();
          await quiet(undefined, signal);
          until = performance.now() + 5;
        }
        if (!toDraw(design, answers, combo)) continue;
        const reason = await loadReason(combo, signal);
        if (signal.aborted) return;
        const result = { ok: reason === null, reason, ms: 0 };
        keepLoad(design, combo, result);
        record(answers, combo.key, result, answers.all.size + 1 >= combos.length);
      }
    }
    void pass().catch((error) => {
      if (!signal.aborted) throw error;
    });
    return () => controller.abort();
  }, [design, answers, combos, kept, loadReason]);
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
  return complete ? null : <Pass design={design} combos={source.combos} />;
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
