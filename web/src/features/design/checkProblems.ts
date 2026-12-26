/* A design's checks as Checks lists them: each finding once per screen, and each state that does
   not load. */
import type { Problem } from '../checks/problems.js';
import { placesSaid, statesSaid } from '../checks/problems.js';
import { resultOf, type CheckJob } from './checkStore.js';
import { byColour, type Finding } from './findings.js';
import { stateName, type Design, type ScreenDef } from './model.js';
import type { CheckedPlan } from './useChecks.js';
import type { Coverage } from './useCoverage.js';

/** A state that does not load, on one screen, for one reason. */
export interface Unloaded {
  screen: ScreenDef;
  state: string;
  profile: string;
  reason: string;
}

export type CheckProblem = Problem & ({ source: 'check'; finding: Finding } | { source: 'load'; load: Unloaded });

const MOST_PLACES = 24;

const labelsOf = (design: Design, job: CheckJob) => ({
  skin: design.file.skins.find((s) => s.id === job.skin)?.label ?? job.skin,
  viewport: job.viewport.label,
});

/** One place a finding was seen, named by what differs between its places. */
export function placeLabel(design: Design, finding: Finding, job: CheckJob): string {
  const { skin, viewport } = labelsOf(design, job);
  const states = new Set(finding.seen.map((j) => j.state.id));
  const profiles = new Set(finding.seen.map((j) => j.profile));
  const profile = design.file.profiles.find((p) => p.id === job.profile)?.label ?? job.profile;
  return [states.size > 1 && stateName(job.state.id), profiles.size > 1 && profile, skin, viewport]
    .filter(Boolean)
    .join(' · ');
}

function whereOf(design: Design, finding: Finding): string {
  const { skins, viewports } = design.file;
  const { seen, screen } = finding;
  // The layout is checked in one skin, so only a colour's skin says something; another skin is
  // checked at one viewport, which says nothing about the others.
  const themes = byColour(finding) ? new Set(seen.map((j) => j.skin)) : new Set<string>();
  const sizes = seen.every((j) => j.colourOnly) ? new Set<string>() : new Set(seen.map((j) => j.viewport.id));
  const places = placesSaid(seen.length, [
    { seen: themes, all: skins },
    { seen: sizes, all: viewports },
  ]);
  return [screen.title, statesSaid(seen.map((j) => stateName(j.state.id))), places].join(' · ');
}

const checkProblem = (design: Design, finding: Finding): CheckProblem => ({
  source: 'check',
  finding,
  key: `${finding.screen.id}|${finding.key}`,
  screen: finding.screen.id,
  severity: finding.severity === 'error' ? 'error' : 'warning',
  kind: finding.check,
  title: finding.message,
  where: whereOf(design, finding),
  places: finding.seen.slice(0, MOST_PLACES).map((job) => ({ key: job.key, label: placeLabel(design, finding, job) })),
});

/** What did not load: found by drawing every state once, or by the checks afterwards. */
function unloaded(plan: CheckedPlan, coverage: Coverage): Unloaded[] {
  const drawn = coverage.combos.flatMap(({ screen, state, profile, key }) => {
    const result = coverage.results.get(key);
    return result?.ok === false
      ? [{ screen, state: state.id, profile, reason: result.reason ?? 'no reason given' }]
      : [];
  });
  const checked = plan.jobs.flatMap((job) => {
    const result = resultOf(plan.results, job);
    if (!result || result.loads) return [];
    const { screen, state, profile } = job;
    return [{ screen, state: state.id, profile, reason: result.reason ?? 'no reason given' }];
  });
  // One per state of a screen: its profiles and sizes fail together.
  const found = new Map<string, Unloaded>();
  for (const load of [...drawn, ...checked]) {
    const key = `${load.screen.id}|load:${load.state}`;
    if (!found.has(key)) found.set(key, load);
  }
  return [...found.values()];
}

const loadProblem = (load: Unloaded): CheckProblem => ({
  source: 'load',
  load,
  key: `${load.screen.id}|load:${load.state}`,
  screen: load.screen.id,
  severity: 'broken',
  kind: 'Page does not load',
  title: `Does not load: ${load.reason}`,
  where: `${load.screen.title} · ${stateName(load.state)} · in every theme and size`,
  places: [{ key: 'all', label: 'Every theme and size' }],
});

export const checkProblems = (design: Design, plan: CheckedPlan, coverage: Coverage): CheckProblem[] => [
  ...unloaded(plan, coverage).map(loadProblem),
  ...plan.findings.map((finding) => checkProblem(design, finding)),
];
