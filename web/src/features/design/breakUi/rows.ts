/* What Checks' Break UI section says of all screens together, and which lines it shows. */
import type { ScreenDef } from '../model.js';
import { isGoing, type Finding, type ScreenResult } from '../breaking/findings.js';
import { countsText } from './words.js';

/** A screen's line: its result and the findings not sorted. */
export interface Row {
  screen: ScreenDef;
  result: ScreenResult;
  left: Finding[];
}

/** With more screens than this, the section folds some. */
export const FOLD_OVER = 8;

const isClean = ({ result, left }: Row) => result.state === 'done' && left.length === 0;

const isNews = ({ result, left }: Row) => left.length > 0 || result.state === 'running' || result.state === 'failed';

const broken = ({ left }: Row) => left.filter((f) => f.level === 'broken').length;

/** Most broken first, then the most findings; then what could not be tried; nothing broken last. */
const worstFirst = (a: Row, b: Row) =>
  broken(b) - broken(a) ||
  b.left.length - a.left.length ||
  Number(b.result.state === 'failed') - Number(a.result.state === 'failed') ||
  Number(isClean(a)) - Number(isClean(b));

/** While screens are being looked at their lines keep their places. */
export function rowsToShow(rows: Row[]): { shown: Row[]; folded: Row[]; label: string } {
  const going = rows.some((r) => isGoing(r.result));
  const ordered = going ? rows : [...rows].sort(worstFirst);
  const clean = going ? [] : ordered.filter(isClean);
  if (rows.length <= FOLD_OVER) return { shown: ordered, folded: [], label: '' };
  if (clean.length > 0) {
    const shown = ordered.filter((r) => !isClean(r));
    return { shown, folded: clean, label: `${clean.length} screens, nothing broke` };
  }
  let free = FOLD_OVER - ordered.filter(isNews).length;
  const shown = ordered.filter((r) => isNews(r) || free-- > 0);
  const folded = ordered.filter((r) => !shown.includes(r));
  return { shown, folded, label: `${folded.length} more screens` };
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 of 3 screens done", of those asked for in this run. */
function doneOf(rows: Row[]): string {
  const done = rows.filter((r) => r.result.state === 'done' || r.result.state === 'failed').length;
  const asked = rows.filter((r) => r.result.state !== 'none' && r.result.state !== 'stopped').length;
  return `${done} of ${counted(asked, 'screen', 'screens')} done`;
}

/** The section's heading, the line under it, its button, and what a screen reader is told: the start
    and the end, not every step between. */
export function sectionOf(rows: Row[]) {
  const going = rows.some((r) => isGoing(r.result));
  const all = rows.flatMap((r) => r.left);
  const found = countsText(all) || 'nothing broke';
  // Before and during a run the number is of screens; after it, the counts by level are said.
  const screens = rows.length > 0 ? `Break UI ${rows.length}` : 'Break UI';
  if (going) {
    const heading = screens;
    return { going, heading, said: 'Breaking', line: doneOf(rows), button: 'Stop' };
  }
  if (rows.some((r) => r.result.state !== 'none'))
    return {
      going,
      heading: all.length > 0 ? `Break UI · ${found}` : 'Break UI',
      said: `Done: ${found}`,
      line: 'Kept in this browser until a screen changes.',
      button: 'Break again',
    };
  const line = rows.length > 0 ? '' : 'No screen has content to try.';
  const button = `Break all ${counted(rows.length, 'screen', 'screens')}`;
  return { going, heading: screens, said: '', line, button };
}
