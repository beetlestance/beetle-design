/* Which combinations load: every screen × state × claimed profile of a version, each drawn once in a hidden
   frame, one at a time. A version never changes, so its results are kept for the page's life. */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';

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
const store = new Map<string, Loaded>();
const listeners = new Set<() => void>();

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

function record(version: string, key: string, result: FrameResult) {
  const before = store.get(version) ?? none;
  if (before.has(key)) return;
  store.set(version, new Map(before).set(key, result));
  for (const changed of listeners) changed();
}

/** The hidden frame drawing one combination; it is told to the store when the runtime answers. */
function Probe({ design, combo }: { design: Design; combo: Combination }) {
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
  const done = useCallback(
    (result: FrameResult) => record(design.versionId, combo.key, result),
    [design.versionId, combo.key],
  );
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

/** The results so far and the hidden frame that fills them in; put `runner` on the page. */
export function useCoverage(design: Design | undefined) {
  const version = design?.versionId ?? '';
  const results = useSyncExternalStore(subscribe, () => store.get(version) ?? none);
  const combos = useMemo(() => (design ? combinationsOf(design) : []), [design]);
  const next = combos.find((c) => !results.has(c.key));
  const runner =
    design && next ? (
      <div className="dz-hidden" aria-hidden="true">
        <Probe key={`${version}|${next.key}`} design={design} combo={next} />
      </div>
    ) : null;
  return { results, combos, runner };
}

export type Coverage = ReturnType<typeof useCoverage>;
