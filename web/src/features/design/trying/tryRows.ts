/* What Try content's section says of all screens together, and which lines it shows. */
import type { ScreenDef } from '../model.js';
import type { Left } from './words.js';

/** A screen's line: what is left to sort of its run, and how many fields it has. */
export interface Row extends Left {
  screen: ScreenDef;
  fields: number;
}

/** With more screens than this, the section folds some. */
export const FOLD_OVER = 8;

const isClean = ({ run, breaks }: Row) => run?.state === 'done' && breaks.length === 0;

const isNews = ({ run, breaks }: Row) => breaks.length > 0 || run?.state === 'running' || run?.state === 'failed';

const errors = ({ breaks }: Row) => breaks.filter((b) => b.stages.some((s) => s.severity === 'error')).length;

/** Errors first, then the most fields broken; then what could not be tried; nothing broken last. */
const worstFirst = (a: Row, b: Row) =>
  errors(b) - errors(a) ||
  b.breaks.length - a.breaks.length ||
  Number(b.run?.state === 'failed') - Number(a.run?.state === 'failed') ||
  Number(isClean(a)) - Number(isClean(b));

const goingIn = (rows: Row[]) => rows.some((r) => r.run?.state === 'waiting' || r.run?.state === 'running');

/** While screens are being tried their lines keep their places. */
export function rowsToShow(rows: Row[]): { shown: Row[]; folded: Row[]; label: string } {
  const going = goingIn(rows);
  const ordered = going ? rows : [...rows].sort(worstFirst);
  const clean = going ? [] : ordered.filter(isClean);
  if (rows.length <= FOLD_OVER) return { shown: ordered, folded: [], label: '' };
  if (clean.length > 0) {
    const shown = ordered.filter((r) => !isClean(r));
    return { shown, folded: clean, label: `${clean.length} screens, nothing breaks` };
  }
  let free = FOLD_OVER - ordered.filter(isNews).length;
  const shown = ordered.filter((r) => isNews(r) || free-- > 0);
  const folded = ordered.filter((r) => !shown.includes(r));
  return { shown, folded, label: `${folded.length} more screens` };
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "3 of 16 screens done", of those asked for in this run. */
function doneOf(rows: Row[]): string {
  const done = rows.filter((r) => r.run?.state === 'done' || r.run?.state === 'failed').length;
  const asked = rows.filter((r) => r.run && r.run.state !== 'stopped').length;
  return `${done} of ${counted(asked, 'screen', 'screens')} done`;
}

/** The section's heading, the line under it, its button, and what a screen reader is told: the start
    and the end, not every step between. */
export function sectionOf(rows: Row[]) {
  const going = goingIn(rows);
  const broken = rows.reduce((n, r) => n + r.breaks.length, 0);
  const breakage = broken > 0 ? counted(broken, 'field breaks', 'fields break') : 'nothing breaks';
  if (going) return { going, heading: 'Try content', said: 'Trying content', line: doneOf(rows), button: 'Stop' };
  if (rows.some((r) => r.run))
    return {
      going,
      heading: broken > 0 ? `Try content · ${breakage}` : 'Try content',
      said: `Tried: ${breakage}`,
      line: 'Kept in this browser until the design changes.',
      button: 'Try again',
    };
  const line = rows.length > 0 ? 'Finds the content that breaks a screen.' : 'No screen has content to try.';
  const button = `Try all ${counted(rows.length, 'screen', 'screens')}`;
  return { going, heading: 'Try content', said: '', line, button };
}
