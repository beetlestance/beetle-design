/* A design's three views, in the order of their tabs and keys. */
export type View = 'review' | 'matrix' | 'coverage';

export const VIEWS: [View, string, string][] = [
  ['review', 'Review', 'Review: one screen at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every screen and state (2)'],
  ['coverage', 'Coverage', 'Coverage: what does not load (3)'],
];
