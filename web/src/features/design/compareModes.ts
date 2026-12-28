/* What a press on the page does while two versions are compared: it comments on After, which stands
   beside Before or alone. */
import type { Mode, Off } from '../../components/Modes.js';
import type { LiveWay } from '../review/compare/modes.js';
import type { Reviewing } from './useReviewing.js';

const COMPARING = {
  inspect: { name: 'Inspect: not in Compare', why: 'Stop comparing to inspect' },
  play: { name: 'Play: not in Compare', why: 'Stop comparing to play' },
};

const OVERLAID = 'Comment in Beside or Alone: here the two versions share one place';

/** Swipe and Difference lay the two pages in one place, where neither takes a press. */
export const laidOver = (way: LiveWay) => way === 'swipe' || way === 'diff';

export const modesOff = (way: LiveWay): Partial<Record<Mode, Off>> =>
  laidOver(way) ? { ...COMPARING, comment: { name: `Comment: ${OVERLAID}`, why: OVERLAID } } : COMPARING;

/** One version over the other has no page to write on: the comment box is away until one has. */
export const writingIn = (way: LiveWay, reviewing: Reviewing): Reviewing =>
  laidOver(way) ? { ...reviewing, writing: { ...reviewing.writing, draft: undefined } } : reviewing;
