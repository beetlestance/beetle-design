/* The screenshots' problems as Checks lists them: each finding of the uploaded scans once per
   screen, and each state with a screenshot missing. A shot without a scan record is "not scanned",
   never clean, and a state not captured on purpose or with no screenshot is no problem. */
import { placesSaid, statesSaid, type Problem, type ScreenRef, type Severity } from '../../checks/problems.js';
import type { Group, Unit } from '../../sides/pairing.js';
import type { Finding, Missing, ReviewModel, Shot } from '../model.js';
import { labelOf } from '../selection.js';

/** A finding on one screenshot of one state. */
export interface Found {
  finding: Finding;
  shot: Shot;
  unit: Unit;
}

export type ShotProblem = Problem &
  ({ source: 'finding'; found: Found[] } | { source: 'missing'; unit: Unit; missing: Missing[]; everywhere: boolean });

const SEVERITY: Record<Finding['impact'], Severity> = {
  critical: 'error',
  serious: 'error',
  moderate: 'warning',
  minor: 'warning',
};

export const whereSaid = (model: ReviewModel, at: { skin: string; viewport: string }) =>
  `${labelOf(model.skins, at.skin)} · ${labelOf(model.viewports, at.viewport)}`;

function found(model: ReviewModel, screen: Group): Map<string, Found[]> {
  const same = new Map<string, Found[]>();
  for (const unit of screen.units) {
    if (!unit.item) continue;
    for (const shot of model.shotsOf(unit.item.id))
      for (const finding of model.findingsOf(shot.id)) {
        const key = JSON.stringify([finding.rule, finding.selector ?? '', finding.message]);
        same.set(key, [...(same.get(key) ?? []), { finding, shot, unit }]);
      }
  }
  return same;
}

function findingProblem(model: ReviewModel, screen: Group, list: Found[]): ShotProblem {
  const [first] = list as [Found];
  // A shot with the same finding twice is one place.
  const places = [...new Map(list.map((f) => [f.shot.id, f])).values()];
  const states = new Set(places.map((f) => f.unit.key));
  const where = placesSaid(places.length, [
    { seen: new Set(places.map((f) => f.shot.skin)), all: model.skins },
    { seen: new Set(places.map((f) => f.shot.viewport)), all: model.viewports },
  ]);
  return {
    source: 'finding',
    found: places,
    // The finding's own stable key, so that a link holds in later revisions.
    key: `${screen.id}|${model.findingKey(first.finding)}`,
    screen: screen.id,
    severity: SEVERITY[first.finding.impact],
    kind: first.finding.tool.startsWith('axe') ? 'Accessibility' : first.finding.rule,
    title: first.finding.message,
    where: [screen.title, statesSaid(places.map((f) => f.unit.title)), where].join(' · '),
    places: places.map(({ shot, unit }) => ({
      key: shot.id,
      label: [states.size > 1 && unit.title, whereSaid(model, shot), shot.variant].filter(Boolean).join(' · '),
    })),
  };
}

function missingProblems(model: ReviewModel, screen: Group): ShotProblem[] {
  return screen.units.flatMap((unit): ShotProblem[] => {
    const missing = unit.item ? model.problemsOf(unit.item.id).missing : [];
    if (missing.length === 0) return [];
    const where = placesSaid(missing.length, [
      { seen: new Set(missing.map((m) => m.skin)), all: model.skins },
      { seen: new Set(missing.map((m) => m.viewport)), all: model.viewports },
    ]);
    const everywhere = missing.length === model.skins.length * model.viewports.length;
    return [
      {
        source: 'missing',
        unit,
        missing,
        everywhere,
        key: `${screen.id}|missing:${unit.key}`,
        screen: screen.id,
        severity: 'broken',
        kind: 'Missing screenshot',
        title: 'No screenshot was captured',
        where: [screen.title, unit.title, where].join(' · '),
        places: everywhere
          ? [{ key: '', label: 'Every theme and size' }]
          : missing.map((m) => ({ key: `${m.skin},${m.viewport}`, label: whereSaid(model, m) })),
      },
    ];
  });
}

export const shotProblems = (model: ReviewModel, screens: readonly Group[]): ShotProblem[] =>
  screens.flatMap((screen) => [
    ...missingProblems(model, screen),
    ...[...found(model, screen).values()].map((list) => findingProblem(model, screen, list)),
  ]);

const unscanned = (model: ReviewModel, unit: Unit) =>
  unit.item !== undefined && model.shotsOf(unit.item.id).some((s) => !model.scanned(s.id));

export const unscannedOf = (model: ReviewModel, screen: Group) => screen.units.filter((u) => unscanned(model, u));

export const screensOf = (model: ReviewModel, screens: readonly Group[]): ScreenRef[] =>
  screens.map((screen) => ({
    id: screen.id,
    title: screen.title,
    note: unscannedOf(model, screen).length > 0 ? 'not scanned' : undefined,
  }));
