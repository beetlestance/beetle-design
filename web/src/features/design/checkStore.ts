/* What to check and what was found. A job is one combination drawn in the check frame; its result
   is kept in the page's memory only, as a version never changes. Nothing is sent to the server. */
import { useSyncExternalStore } from 'react';
import type { FrameFinding } from '../../../frame/protocol.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { comboKey, type Coverage } from './useCoverage.js';

export type Viewport = Design['file']['viewports'][number];

export interface CheckJob {
  key: string;
  /** Its screen, state and profile, as Coverage names them. */
  combo: string;
  screen: ScreenDef;
  state: StateDef;
  profile: string;
  skin: string;
  viewport: Viewport;
  /** Contrast, tones and colour tokens alone: a skin does not change the layout. */
  colourOnly: boolean;
}

export interface CheckResult {
  /** A state that does not load is not checked, and never will be. */
  loads: boolean;
  /** Why it could not be checked; null when it was. */
  reason: string | null;
  findings: FrameFinding[];
  /** Findings over the limit of one page, the least severe. */
  dropped: number;
}

export type Results = ReadonlyMap<string, CheckResult>;

export function jobOf(at: Omit<CheckJob, 'key' | 'combo' | 'colourOnly'>, colourOnly = false): CheckJob {
  const combo = comboKey(at.screen.id, at.state.id, at.profile);
  const place = [combo, at.skin, at.viewport.id].join('|');
  return { ...at, combo, colourOnly, key: colourOnly ? `${place}|colour` : place };
}

/** A full check answers for a colour check of the same combination. */
export const resultOf = (results: Results, job: CheckJob): CheckResult | undefined =>
  results.get(job.key) ?? (job.colourOnly ? results.get(jobOf(job).key) : undefined);

const widest = (viewports: readonly Viewport[]) =>
  viewports.reduce((wide, v) => (v.width > wide.width ? v : wide), viewports[0] as Viewport);

/** Every combination that loads: the layout at each viewport in the first skin, the colours of
    each other skin at the widest. Skins plus viewports, not their product. */
export function planOf(design: Design, { combos, results }: Coverage): CheckJob[] {
  const { skins, viewports } = design.file;
  const [first, ...others] = skins;
  return combos
    .filter((c) => results.get(c.key)?.ok)
    .flatMap((c) => [
      ...viewports.map((viewport) => jobOf({ ...c, skin: first?.id ?? '', viewport })),
      ...others.map((skin) => jobOf({ ...c, skin: skin.id, viewport: widest(viewports) }, true)),
    ]);
}

const VERSIONS_KEPT = 4;
const none: Results = new Map();
const store = new Map<string, Results>();
const listeners = new Set<() => void>();

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

function put(version: string, results: Results) {
  store.set(version, results);
  for (const old of [...store.keys()].slice(0, -VERSIONS_KEPT)) store.delete(old);
  for (const changed of listeners) changed();
}

export const record = (version: string, jobs: CheckJob[], result: CheckResult) =>
  put(version, new Map([...(store.get(version) ?? none), ...jobs.map((job) => [job.key, result] as const)]));

/** Forgets what could not be checked, so it is tried again. */
export const retry = (version: string) =>
  put(
    version,
    new Map([...(store.get(version) ?? none)].filter(([, result]) => result.reason === null || !result.loads)),
  );

export const useResults = (version: string): Results =>
  useSyncExternalStore(subscribe, () => store.get(version) ?? none);
