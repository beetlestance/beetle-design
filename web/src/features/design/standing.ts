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

const stood = (comments: Placed[], approved: boolean): Stood => {
  const open = comments.filter((p) => isUnfixed(p.comment)).length;
  if (open > 0) return { status: 'changes', open };
  if (comments.some((p) => p.comment.status === 'fixed')) return { status: 'fixed', open };
  return { status: approved ? 'approved' : 'undecided', open };
};

export function standingsOf(design: Design, review: DesignReviewResponse | undefined) {
  const all = (review?.comments ?? []).map((c) => placedIn(design, c));
  const here = all.filter((p) => p.lacks !== 'screen');
  const screen = (id: string): Stood => ({
    status: review?.statuses[id] ?? 'undecided',
    open: here.filter((p) => p.spot.screen === id && isUnfixed(p.comment)).length,
  });
  const state = (id: string, stateId: string): Stood =>
    stood(
      here.filter((p) => p.spot.screen === id && p.spot.state === stateId),
      screen(id).status === 'approved',
    );
  /** Comments not resolved on screens this version no longer has. */
  const gone = all.filter((p) => p.lacks === 'screen' && p.comment.status !== 'resolved');
  return { screen, state, gone };
}

export const needsYou = ({ status }: Stood) => status === 'changes' || status === 'fixed';
