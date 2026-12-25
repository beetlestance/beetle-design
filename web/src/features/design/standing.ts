/* Where each screen and state stands, from the comments and approvals: the words of the side panel
   and Matrix. Pure. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { MARK_WORDS } from '../../components/ScreenTree.js';
import type { Design } from './model.js';
import { isUnfixed, placedIn, type Placed } from './places.js';

export type Standing = 'approved' | 'changes' | 'fixed' | 'undecided';

export const STANDING_WORDS: Record<Standing, string> = MARK_WORDS;

export interface Stood {
  status: Standing;
  /** Open and reopened comments. */
  open: number;
}

const openIn = (comments: Placed[]) => comments.filter((p) => isUnfixed(p.comment)).length;

/** A state of a screen that is not approved, from its comments. */
const stood = (comments: Placed[]): Stood => {
  const open = openIn(comments);
  if (open > 0) return { status: 'changes', open };
  return { status: comments.some((p) => p.comment.status === 'fixed') ? 'fixed' : 'undecided', open };
};

export function standingsOf(design: Design, review: DesignReviewResponse | undefined) {
  const all = (review?.comments ?? []).map((c) => placedIn(design, c));
  const here = all.filter((p) => p.lacks !== 'screen');
  const screen = (id: string): Stood => ({
    status: review?.statuses[id] ?? 'undecided',
    open: openIn(here.filter((p) => p.spot.screen === id)),
  });
  /** An approved screen's states are approved, older open comments and all; one that does not load
      was not there to approve. */
  const state = (id: string, stateId: string, fails: boolean): Stood => {
    const comments = here.filter((p) => p.spot.screen === id && p.spot.state === stateId);
    if (screen(id).status !== 'approved') return stood(comments);
    return { status: fails ? 'undecided' : 'approved', open: openIn(comments) };
  };
  /** Comments not resolved on screens this version no longer has. */
  const gone = all.filter((p) => p.lacks === 'screen' && p.comment.status !== 'resolved');
  return { screen, state, gone };
}

export const needsYou = ({ status }: Stood) => status === 'changes' || status === 'fixed';
