/* Which combinations load: every screen × state × claimed profile of a version, each drawn once, one after
   another in one hidden frame. A version never changes, so its results are kept for the page's life, and
   what the runtime answered is kept by the installation (results.ts), so a later visit draws nothing. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { thisBrowser } from '../../app/browser.js';
import { ANSWER_MS, LiveFrame, type FrameResult } from './LiveFrame.js';
import { sameDrawing } from './sharing.js';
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

/** The runtime's own answer about a design is kept; a frame that did not answer, or failed by
    itself, is tried again. */
function keepLoad(design: Design, combo: Combination, { ok, reason, ms }: FrameResult) {
  const ofDesign = ok || (ms < ANSWER_MS && !reason?.startsWith('the runtime failed'));
  if (design.project === undefined || !ofDesign) return;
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

interface ProbeProps {
  design: Design;
  combo: Combination;
  onAnswer: (combo: Combination, result: FrameResult) => void;
}

/** Draws one combination after another; each answer is handed on. */
function Probe({ design, combo, onAnswer }: ProbeProps) {
  const viewport = design.file.viewports.at(-1) as Design['file']['viewports'][number];
  const drawing = useMemo(
    () =>
      drawingOf(design, {
        screen: combo.screen,
        state: combo.state,
        profile: combo.profile,
        skin: design.file.skins[0]?.id ?? '',
      }),
    [design, combo],
  );
  const payload = drawing.ok ? drawing.payload : undefined;
  const last = useRef<{ payload: typeof payload; result: FrameResult }>(undefined);
  const done = useCallback(
    (result: FrameResult) => {
      last.current = { payload, result };
      onAnswer(combo, result);
    },
    [onAnswer, combo, payload],
  );
  // The frame does not draw what it already shows again, so the same page has the same answer.
  useEffect(() => {
    const known = last.current;
    if (payload && known?.payload && payload.open === known.payload.open && sameDrawing(known.payload, payload))
      done(known.result);
  }, [payload, done]);
  if (!drawing.ok) return <Refused reason={drawing.reason} onResult={done} />;
  return (
    <LiveFrame
      payload={drawing.payload}
      width={viewport.width}
      height={viewport.height}
      scale={1}
      title="Coverage check"
      inert
      onResult={done}
    />
  );
}

/** A combination that cannot be drawn at all: its reason is the result. */
function Refused({ reason, onResult }: { reason: string; onResult: (result: FrameResult) => void }) {
  useEffect(() => onResult({ ok: false, reason, ms: 0 }), [reason, onResult]);
  return null;
}

/** The pass: takes one combination after another while the reader is still, and draws it. Only it
    re-renders between the batches it publishes. */
function Pass({ design, combos }: { design: Design; combos: Combination[] }) {
  const [answers] = useState(() => answersOf(design.versionId));
  const kept = useKeptChanges();
  const [answered, setAnswered] = useState(0);
  // One frame for them all: loading it takes longer than drawing. A failure may have broken it, so then a new one.
  const [now, setNow] = useState<{ combo: Combination; life: number }>();
  useEffect(() => takeUp(design, answers, combos), [design, answers, combos, kept]);
  useEffect(() => {
    let wanted = true;
    void quiet().then(() => {
      const combo = wanted ? combos.find((c) => toDraw(design, answers, c)) : undefined;
      if (combo) setNow({ combo, life: [...answers.all.values()].filter(({ ok }) => !ok).length });
    });
    return () => {
      wanted = false;
    };
  }, [design, answers, combos, kept, answered]);
  const onAnswer = useCallback(
    (combo: Combination, result: FrameResult) => {
      if (answers.all.has(combo.key)) return;
      keepLoad(design, combo, result);
      record(answers, combo.key, result, answers.all.size + 1 >= combos.length);
      setAnswered((n) => n + 1);
    },
    [design, answers, combos],
  );
  if (!now) return null;
  return (
    <div className="dz-hidden" aria-hidden="true">
      <Probe key={now.life} design={design} combo={now.combo} onAnswer={onAnswer} />
    </div>
  );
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
