/* A design's four views, in the order of their tabs and keys. */
export type View = 'review' | 'matrix' | 'findings' | 'coverage';

export const VIEWS: [View, string, string][] = [
  ['review', 'Review', 'Review: one screen at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every screen and state (2)'],
  ['findings', 'Findings', 'Findings: what the checks found (3)'],
  ['coverage', 'Coverage', 'Coverage: what was checked, and what does not load (4)'],
];
