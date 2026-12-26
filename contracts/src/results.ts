/* The name a comparison of two drawings is kept under. The page compares and keeps; the
   installation reads the same names to say whether an approval carries to a later version
   (docs/system/designs.md#approvals-that-carry). */

/** Raised by hand when what counts as drawn the same changes (web/frame/seen.ts): every kept
    comparison is then made again. */
export const COMPARE_RUN = 3;

/** The earlier rule whose "same" still holds for an approval: the rule since has only stopped
    counting what cannot be seen. Its "differs" is not taken. */
const HELD_RUN = 2;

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

/** The name the same comparison was kept under by the earlier rule. */
export const heldName = (name: string): string => name.replace(`s|${COMPARE_RUN}|`, `s|${HELD_RUN}|`);
