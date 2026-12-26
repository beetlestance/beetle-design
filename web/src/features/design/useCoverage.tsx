/* Which combinations load: every screen × state × claimed profile of a version, one after another. Each
   is put together as the frame's runtime does to draw it (frame/render.ts), without the styles and
   the layout, so it needs no frame and no second copy of the design. A version never changes, so its
   results are kept for the page's life and by the installation (results.ts). */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { unstamp } from '../../../frame/expand.js';
import { reasonOf, unopened } from '../../../frame/render.js';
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

type Loaded = ReadonlyMap<string, FrameResult>;

const none: Loaded = new Map();
/** Answers are published together, at most this often: each time redraws the whole view. */
const PUBLISH_MS = 250;

/** A version's answers: all there are, and those the views have been told of. */
interface Answers {
  all: Map<string, FrameResult>;
  shown: Loaded;
  timer: ReturnType<typeof setTimeout> | undefined;
}

const store = new Map<string, Answers>();
const listeners = new Set<() => void>();

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

function answersOf(version: string): Answers {
  const found = store.get(version) ?? { all: new Map(), shown: none, timer: undefined };
  store.set(version, found);
  return found;
}

function publish(answers: Answers) {
  clearTimeout(answers.timer);
  answers.timer = undefined;
  answers.shown = new Map(answers.all);
  for (const changed of listeners) changed();
}

/** Said at once when asked to; a failure closes an approval, so it is not held back either. */
function record(answers: Answers, key: string, result: FrameResult, now: boolean) {
  if (answers.all.has(key)) return;
  answers.all.set(key, result);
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
    answers.all.set(combo.key, { ok: kept.loads, reason: kept.reason, ms: 0 });
    found = true;
  }
  if (found) publish(answers);
}

/** Whether a combination is to be drawn: not answered, and known not to have been before. */
const toDraw = (design: Design, answers: Answers, combo: Combination) =>
  !answers.all.has(combo.key) && (design.project === undefined || isKnown(design.project, nameOf(design, combo)));

/** Answers why a combination does not load, or null. A screen is put together once for a profile:
    what a state adds is only the element it opens. Only one screen's pages are held. */
function loadReasons(design: Design) {
  let held: { screen: string; pages: Map<string, { root: Element; reason: string | null }> } | undefined;
  return ({ screen, state, profile }: Combination): string | null => {
    const drawing = drawingOf(design, { screen, state, profile, skin: design.file.skins[0]?.id ?? '' });
    if (!drawing.ok) return drawing.reason;
    const { payload } = drawing;
    if (held?.screen !== screen.id) held = { screen: screen.id, pages: new Map() };
    let page = held.pages.get(profile);
    if (!page) {
      const root = parseMarkup(payload.screen);
      unstamp(root);
      page = { root, reason: reasonOf({ ...payload, open: null, key: 0 }, root, parseComponent) };
      held.pages.set(profile, page);
    }
    return page.reason ?? unopened(page.root, payload.screenPath, payload.open);
  };
}

/** The pass: takes one combination after another while the reader is still, each in a task of its
    own. Only it re-renders between the batches it publishes. */
function Pass({ design, combos }: { design: Design; combos: Combination[] }) {
  const [answers] = useState(() => answersOf(design.versionId));
  const kept = useKeptChanges();
  const [answered, setAnswered] = useState(0);
  const [loadReason] = useState(() => loadReasons(design));
  useEffect(() => takeUp(design, answers, combos), [design, answers, combos, kept]);
  useEffect(() => {
    let wanted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = () => {
      const combo = wanted ? combos.find((c) => toDraw(design, answers, c)) : undefined;
      if (!combo) return;
      const reason = loadReason(combo);
      const result = { ok: reason === null, reason, ms: 0 };
      keepLoad(design, combo, result);
      record(answers, combo.key, result, answers.all.size + 1 >= combos.length);
      setAnswered((n) => n + 1);
    };
    void quiet().then(() => {
      if (wanted) timer = setTimeout(next);
    });
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [design, answers, combos, kept, answered, loadReason]);
  return null;
}

/** The results so far and the pass that fills them in; put `runner` on the page. */
export function useCoverage(design: Design | undefined) {
  const version = design?.versionId ?? '';
  const results = useSyncExternalStore(subscribe, () => store.get(version)?.shown ?? none);
  const combos = useMemo(() => (design ? combinationsOf(design) : []), [design]);
  const runner =
    design && combos.some((c) => !results.has(c.key)) ? <Pass key={version} design={design} combos={combos} /> : null;
  return { results, combos, runner };
}

export type Coverage = ReturnType<typeof useCoverage>;
