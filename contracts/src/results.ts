/** Only the isolated worker may publish this generation. */
export const COMPARE_RUN = 7;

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

/** Says that a screen's states were sorted by what their drawings read: those with no comparison yet
    may differ. `before` is `-` for a screen the earlier version has not. */
export const sortedName = ({
  before,
  after,
  screen,
}: {
  before: string | null;
  after: string;
  screen: string;
}): string => ['d', COMPARE_RUN, before ?? '-', after, screen].join('|');

export const comparisonName = ({ before, after, screen, state, profile, skin, viewport, was }: Compared): string =>
  ['s', COMPARE_RUN, before, after, screen, state, profile, skin, viewport, ...(was === undefined ? [] : [was])].join(
    '|',
  );
