/* Break UI's findings as Checks lists them: what is not sorted, broken as Broken, ugly and fragile
   as Warning. */
import type { Problem } from '../../checks/problems.js';
import type { Design, ScreenDef } from '../model.js';
import type { Finding, ScreenResult } from '../breaking/findings.js';
import type { Row } from './rows.js';
import { placeName, placesShort } from './words.js';

export type BreakProblem = Problem & { source: 'break'; finding: Finding; at: ScreenDef; result: ScreenResult };

/** Every size the design has, at once. */
export const ALL_SIZES = 'all';

function placesOf(design: Design, { places }: Finding) {
  const every = design.file.viewports.every((v) => places.includes(v.id));
  return [
    ...(every ? [{ key: ALL_SIZES, label: 'All sizes' }] : []),
    ...places.map((id) => ({ key: id, label: placeName(design, id) })),
  ];
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const breakProblems = (design: Design, rows: Row[]): BreakProblem[] =>
  rows.flatMap(({ screen, result, left }) =>
    left.map((finding): BreakProblem => ({
      source: 'break',
      finding,
      at: screen,
      result,
      key: `${screen.id}|break:${finding.key}`,
      screen: screen.id,
      severity: finding.level === 'broken' ? 'broken' : 'warning',
      kind: 'Break UI',
      title: `${finding.name}: ${lower(finding.message)}`,
      where: `${screen.title} · Break UI · ${lower(placesShort(design, finding))}`,
      places: placesOf(design, finding),
    })),
  );
