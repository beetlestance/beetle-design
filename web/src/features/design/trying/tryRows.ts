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

/** The section's heading, the line under it and its button. */
export function sectionOf(rows: Row[]) {
  const going = goingIn(rows);
  const tried = rows.some((r) => r.run);
  const broken = rows.reduce((n, r) => n + r.breaks.length, 0);
  const done = rows.filter((r) => r.run?.state === 'done' || r.run?.state === 'failed').length;
  const heading =
    tried && !going && broken > 0
      ? `Try content · ${broken} ${broken === 1 ? 'field breaks' : 'fields break'}`
      : 'Try content';
  const screens = `${rows.length} ${rows.length === 1 ? 'screen' : 'screens'}`;
  const asked = rows.filter((r) => r.run).length;
  const sofar = `${done} of ${asked} ${asked === 1 ? 'screen' : 'screens'} done`;
  if (going) return { going, tried, heading, line: sofar, button: 'Stop' };
  if (tried)
    return { going, tried, heading, line: 'Kept in this browser until the design changes.', button: 'Try again' };
  const line = rows.length > 0 ? 'Finds the content that breaks a screen.' : 'No screen has content to try.';
  return { going, tried, heading, line, button: `Try all ${screens}` };
}
