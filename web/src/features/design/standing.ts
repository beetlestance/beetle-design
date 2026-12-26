/* Where each screen and state stands, from the comments and approvals: the words of the side panel
   and Matrix. Pure. */
import { onAScreen, type DesignReviewResponse } from '@beetle-design/contracts';
import { MARK_WORDS } from '../../components/screenRows.js';
import type { Design } from './model.js';
import { isUnfixed, placedIn, type Placed } from './places.js';

export type Standing = 'approved' | 'changes' | 'fixed' | 'undecided';

export const STANDING_WORDS: Record<Standing, string> = MARK_WORDS;

export interface Stood {
  status: Standing;
  /** Open and reopened comments. */
  open: number;
  /** A fixed comment waits to be checked. */
  fixed: boolean;
}

const openIn = (comments: Placed[]) => comments.filter((p) => isUnfixed(p.comment)).length;

const fixedIn = (comments: Placed[]) => comments.some((p) => p.comment.status === 'fixed');

/** A state that is not approved, from its comments. */
const stood = (comments: Placed[]): Stood => {
  const open = openIn(comments);
  const fixed = fixedIn(comments);
  if (open > 0) return { status: 'changes', open, fixed };
  return { status: fixed ? 'fixed' : 'undecided', open, fixed };
};

const groupedBy = (comments: Placed[], key: (p: Placed) => string) => {
  const out = new Map<string, Placed[]>();
  for (const p of comments) {
    const found = out.get(key(p));
    if (found) found.push(p);
    else out.set(key(p), [p]);
  }
  return out;
};

/** Every comment is placed and indexed by screen and state once. */
function standings(design: Design, review: DesignReviewResponse | undefined) {
  const all = (review?.comments ?? []).map((c) => placedIn(design, c));
  // One on a component or the Stylesheet counts on no screen.
  const here = all.filter((p) => p.lacks !== 'screen' && onAScreen(p.comment));
  const onScreen = groupedBy(here, (p) => p.spot.screen);
  const inState = groupedBy(here, (p) => `${p.spot.screen}/${p.spot.state}`);
  const screen = (id: string): Stood => ({
    status: review?.statuses[id] ?? 'undecided',
    open: openIn(onScreen.get(id) ?? []),
    fixed: fixedIn(onScreen.get(id) ?? []),
  });
  /** An approved state stays approved, older open comments and all; one that does not load was not
      there to approve. */
  const state = (id: string, stateId: string, fails: boolean): Stood => {
    const comments = inState.get(`${id}/${stateId}`) ?? [];
    if (review?.stateStatuses[id]?.[stateId] !== 'approved') return stood(comments);
    return { status: fails ? 'undecided' : 'approved', open: openIn(comments), fixed: fixedIn(comments) };
  };
  /** Comments not resolved on screens, components and tokens this version no longer has. */
  const gone = all.filter((p) => p.lacks === 'screen' && p.comment.status !== 'resolved');
  return { screen, state, gone };
}

const made = new WeakMap<Design, WeakMap<object, ReturnType<typeof standings>>>();
const NO_REVIEW = {};

export function standingsOf(design: Design, review: DesignReviewResponse | undefined) {
  const mine = made.get(design) ?? new WeakMap<object, ReturnType<typeof standings>>();
  made.set(design, mine);
  const found = mine.get(review ?? NO_REVIEW) ?? standings(design, review);
  mine.set(review ?? NO_REVIEW, found);
  return found;
}
