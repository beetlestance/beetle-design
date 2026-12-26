/* What to check and what was found. A job is one combination drawn in the check frame; its result
   is kept (results.ts) under the stamp of what it came from, so a later version whose screen is the
   same has it too. */
import { useSyncExternalStore } from 'react';
import type { FrameFinding } from '../../../frame/protocol.js';
import type { StyleReading } from '../../../frame/styles-protocol.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { thisBrowser } from '../../app/browser.js';
import { askFor, isKnown, keep as keepResult, keptUnder } from './results.js';
import { stampOf } from './stamp.js';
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
  /** The browser that found it; left out, this one. */
  browser?: string;
  /** What the drawing uses, of the one job of each state that is asked for it (`readsStyles`). */
  styles?: StyleReading | undefined;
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

/** One drawing of each state answers for Styles in use: the first theme, the widest size and the
    screen's first content. */
export const readsStyles = ({ file }: Design, { screen, profile, skin, viewport, colourOnly }: CheckJob) =>
  !colourOnly &&
  skin === file.skins[0]?.id &&
  viewport.id === widest(file.viewports).id &&
  profile === screen.profiles[0];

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

const nameOf = (design: Design, { screen, state, profile, skin, viewport, colourOnly }: CheckJob) =>
  ['c', stampOf(design, screen, profile), state.id, skin, viewport.id, colourOnly ? 'colour' : ''].join('|');

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

function keep(version: string, results: Results) {
  store.set(version, results);
  for (const old of [...store.keys()].slice(0, -VERSIONS_KEPT)) store.delete(old);
}

function put(version: string, results: Results) {
  keep(version, results);
  for (const changed of listeners) changed();
}

/** Whether it is known what was found before of this job, so that it is checked or not. */
export const known = (design: Design, job: CheckJob) =>
  design.project === undefined || isKnown(design.project, nameOf(design, job));

/** Asks for what was found before of the jobs not yet answered, and takes up what has arrived. Said
    to no one: whoever asks reads the results straight after. */
export function recall(design: Design, jobs: CheckJob[]) {
  const results = store.get(design.versionId) ?? none;
  const { project } = design;
  if (project === undefined) return;
  const open = jobs.filter((job) => !results.has(job.key));
  askFor(
    project,
    open.map((job) => nameOf(design, job)),
  );
  const found = open.flatMap((job) => {
    const kept = keptUnder(project, nameOf(design, job));
    if (!kept || !isKnown(project, nameOf(design, job))) return [];
    return [[job.key, { ...(kept.result as CheckResult), browser: kept.browser }] as const];
  });
  if (found.length > 0) keep(design.versionId, new Map([...results, ...found]));
}

/** Only what was checked is kept: the rest is tried again. */
export function record(design: Design, jobs: CheckJob[], result: CheckResult) {
  const { project } = design;
  if (project !== undefined && result.reason === null)
    for (const job of jobs) keepResult(project, nameOf(design, job), { browser: thisBrowser, result });
  const before = store.get(design.versionId) ?? none;
  put(design.versionId, new Map([...before, ...jobs.map((job) => [job.key, result] as const)]));
}

/** "Chrome 142 on macOS and Safari 19 on iOS": the browsers that found these. */
export function foundIn(results: Iterable<CheckResult | undefined>): string {
  const browsers = new Set([...results].flatMap((r) => (r ? [r.browser ?? thisBrowser] : [])));
  return new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(browsers.size ? browsers : [thisBrowser]);
}

/** Forgets what could not be checked, so it is tried again. */
export const retry = (version: string) =>
  put(
    version,
    new Map([...(store.get(version) ?? none)].filter(([, result]) => result.reason === null || !result.loads)),
  );

export const useJobResult = (version: string, job: CheckJob) =>
  useSyncExternalStore(subscribe, () => resultOf(store.get(version) ?? none, job));

export const useResults = (version: string): Results =>
  useSyncExternalStore(subscribe, () => store.get(version) ?? none);
