/* A design's five views, in the order of their tabs and keys. A direction has only Review and the
   way back to Directions. */
export type View = 'review' | 'matrix' | 'findings' | 'coverage' | 'directions';

export const VIEWS: [View, string, string][] = [
  ['review', 'Review', 'Review: one screen at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every screen and state (2)'],
  ['findings', 'Findings', 'Findings: what the checks found (3)'],
  ['coverage', 'Coverage', 'Coverage: what was checked, and what does not load (4)'],
  ['directions', 'Directions', 'Directions: other ideas for the design, side by side (5)'],
];

export const viewsOf = (direction: boolean) =>
  direction ? VIEWS.filter(([id]) => id === 'review' || id === 'directions') : VIEWS;

/** The key that opens a view, whichever views are on screen. */
export const keyOf = (view: View) => String(VIEWS.findIndex(([id]) => id === view) + 1);
