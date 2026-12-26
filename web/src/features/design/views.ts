/* A design's three views, in the order of their tabs and keys. */
export type View = 'review' | 'matrix' | 'checks';

export const VIEWS: [View, string, string][] = [
  ['review', 'Review', 'Review: one screen at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every screen and state (2)'],
  ['checks', 'Checks', 'Checks: what was checked and what was found (3)'],
];

/** The key that opens a view. */
export const keyOf = (view: View) => String(VIEWS.findIndex(([id]) => id === view) + 1);
