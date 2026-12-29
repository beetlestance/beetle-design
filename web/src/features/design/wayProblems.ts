/* The ways' findings as Checks lists them, each with its file and line. */
import type { ScreenRef } from '../checks/problems.js';
import { statesSaid, type Problem } from '../checks/problems.js';
import { stateName, type Design } from './model.js';
import { useDesignWays, type WayFinding } from './ways.js';
import type { ReadyWorkspace } from './workspace.js';

export type WayProblem = Problem & { source: 'way'; finding: WayFinding };

/** For what is written for the whole design, on no screen. */
export const WAYS_ROW: ScreenRef = { id: 'bd ways', title: 'Interactions' };

export const written = ({ path, line }: WayFinding) => (line === undefined ? path : `${path}:${line}`);

export function wayProblems(design: Design, findings: readonly WayFinding[]): WayProblem[] {
  return findings.map((finding, at) => {
    const screen = design.screens.find((s) => s.id === finding.screen);
    const states = finding.states ? statesSaid(finding.states.map(stateName)) : undefined;
    return {
      source: 'way',
      finding,
      key: `${screen?.id ?? WAYS_ROW.id}|way:${at}`,
      screen: screen?.id ?? WAYS_ROW.id,
      severity: 'warning',
      kind: finding.kind === 'flow' ? 'Flows' : 'Interactions',
      title: finding.message,
      where: [screen?.title, states, written(finding)].filter(Boolean).join(' · '),
      places: [],
    };
  });
}

export function useWayProblems({ project, design }: ReadyWorkspace) {
  const { data, isPending } = useDesignWays(project, design);
  return { problems: wayProblems(design, data?.findings ?? []), pending: isPending };
}
