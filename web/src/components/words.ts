/* Words both sides say, so that they cannot drift apart. */

/** The empty comments panel. */
export const PRESS_TO_COMMENT = 'Press anywhere on the page to comment, or press c.';

/** What a Viewer is told when they try to comment or decide (`c`, `a`). */
export const READ_ONLY_SAID = 'Read only: you are a Viewer on this project.';

export const counted = (n: number, what: string) => `${n} ${what} ${n === 1 ? 'comment' : 'comments'}`;

/** Where a state stands, over its comments: "Changes requested · 2 open comments". `n` is its open
    comments while changes are asked, its fixed ones once they are to be checked. */
export function standingSaid(status: 'changes' | 'fixed' | 'undecided', n: number): string {
  if (status === 'undecided') return 'Not decided yet';
  const label = status === 'changes' ? 'Changes requested' : 'Fixed, check it';
  return n > 0 ? `${label} · ${counted(n, status === 'changes' ? 'open' : 'fixed')}` : label;
}
