/** Only the isolated worker may publish this generation. */
export const COMPARE_RUN = 6;

/** One drawing of a screen in two versions; `before` and `after` are the installation's hashes of
    what the screen is made of in each. */
export interface Compared {
  before: string;
  after: string;
  screen: string;
  state: string;
  profile: string;
  skin: string;
  viewport: string;
  /** The state's id in the earlier version, for one that moved there from another place. */
  was?: string;
}

export const comparisonName = ({ before, after, screen, state, profile, skin, viewport, was }: Compared): string =>
  ['s', COMPARE_RUN, before, after, screen, state, profile, skin, viewport, ...(was === undefined ? [] : [was])].join(
    '|',
  );
