/* What Export comments calls what it lists: a revision of the screenshots, a version of the design
   or one of its variants. */
export interface Words {
  noun: 'revision' | 'version' | 'variant';
  /** The heading of the comments not made on the one on screen, and why they are left out. */
  others: string;
  whyLeft: string;
  /** What the comments are grouped by, in the count at the foot. */
  group: 'case' | 'place';
  /** What the report holds of each comment. */
  holds: string;
  empty: (project: string) => string;
}

const nothing = (where: string) => `Nothing ${where} is waiting for a fix, so there is nothing to export.`;

export const SHOT_WORDS: Words = {
  noun: 'revision',
  others: 'From earlier revisions',
  whyLeft: 'Not included unless you choose them: they were made on an older screenshot.',
  group: 'case',
  holds: 'their text, author, case and shot names, pin points and links',
  empty: (project) => nothing(`in ${project}`),
};

export const DESIGN_WORDS: Words = {
  noun: 'version',
  others: 'From other versions',
  whyLeft: 'Not included unless you choose them: they were made on another version.',
  group: 'place',
  holds: 'their text, author, screen, state and component names, theme, viewport and links',
  empty: (project) => nothing(`in the design of ${project}`),
};

export const VARIANT_WORDS: Words = { ...DESIGN_WORDS, noun: 'variant', empty: () => nothing('on this variant') };
