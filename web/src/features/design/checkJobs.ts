/* What there is to check in a version and the names its results are kept under. Pure: the page
   draws what is missing (checkStore.ts), the renderer's list only reads what is kept (listing.ts). */
import type { FrameFinding } from '../../../frame/protocol.js';
import { combinationsOf, comboKey, type Coverage, type Loaded } from './combos.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { stampOf } from './stamp.js';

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

export const widest = (viewports: readonly Viewport[]) =>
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

const plans = new WeakMap<Design, CheckJob[]>();
/** Every job there can be, as if each combination loaded. */
export function everyJob(design: Design) {
  const known = plans.get(design);
  if (known) return known;
  const combos = combinationsOf(design);
  const results = new Map(combos.map((c) => [c.key, { ok: true, reason: null, ms: 0 }]));
  const jobs = planOf(design, { combos, results });
  plans.set(design, jobs);
  return jobs;
}

/** The jobs of a version of which not every combination is known to load or not: those that load,
    and those with a result. */
export const openJobs = (all: readonly CheckJob[], loaded: Loaded, results: Results): CheckJob[] =>
  all.filter((job) => loaded.get(job.combo)?.ok || resultOf(results, job));

/** Under a name that changes with what the screen is made of and with the runtime (stamp.ts). */
export const loadName = (
  design: Design,
  { screen, state, profile }: { screen: ScreenDef; state: StateDef; profile: string },
) => ['c', stampOf(design, screen, profile), state.id, 'load'].join('|');

const namedAs = (kind: 'c' | 'u', design: Design, job: CheckJob) =>
  [
    kind,
    stampOf(design, job.screen, job.profile),
    job.state.id,
    job.skin,
    job.viewport.id,
    job.colourOnly ? 'colour' : '',
  ].join('|');

export const checkName = (design: Design, job: CheckJob) => namedAs('c', design, job);

/** What one drawing uses, for Styles in use. */
export const styleName = (design: Design, job: CheckJob) => namedAs('u', design, job);

/** Whether this job's drawing is the one read for its state and theme: at the widest size, with the
    screen's first content. */
export const readsStyles = ({ file }: Design, { screen, profile, skin, viewport, colourOnly }: CheckJob) =>
  colourOnly !== (skin === file.skins[0]?.id) &&
  viewport.id === widest(file.viewports).id &&
  profile === screen.profiles[0];
