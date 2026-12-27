/* What a screen's state (design) or a case's (screenshots) review says, in one place: the review answers,
   Home's counts and the handoff all ask here (docs/system/review.md#status). */
import { legacyOwner, localActor } from './people.js';

export type ReviewStatus = 'approved' | 'changes' | 'fixed' | 'undecided';

/** A person is a signed-in account or a browser's session. A token (an agent's, or a program's run
    for a person) and a service account are not. A comment with no author is from before identities,
    the installation's owner's. */
export const isPerson = (actor: string): boolean =>
  actor === localActor || actor === legacyOwner || actor.startsWith('user:');

export interface StatusComment {
  status: 'open' | 'fixed' | 'resolved' | 'reopened';
  by?: string;
  at?: string;
  reopenedBy?: string;
  reopenedAt?: string;
}

export interface StatusDecision {
  decision?: 'approved' | 'changes';
  decidedAt?: string;
}

const personMade = (c: StatusComment) => isPerson(c.by ?? legacyOwner);
const personReopened = (c: StatusComment) => c.reopenedBy !== undefined && isPerson(c.reopenedBy);

/** A person commented, or reopened a comment, after this time. */
const saidSince = (comments: readonly StatusComment[], since: string) =>
  comments.some((c) => (personMade(c) && (c.at ?? '') > since) || (personReopened(c) && (c.reopenedAt ?? '') > since));

/** First match wins: approved with nothing said since; an open or reopened comment of a person; a
    fixed one waiting to be checked; else undecided. A stored `changes` decision counts for nothing. */
export function reviewStatus(decision: StatusDecision | undefined, comments: readonly StatusComment[]): ReviewStatus {
  if (decision?.decision === 'approved' && !saidSince(comments, decision.decidedAt ?? '')) return 'approved';
  const counted = comments.filter((c) => personMade(c) || personReopened(c));
  if (counted.some((c) => c.status === 'open' || c.status === 'reopened')) return 'changes';
  return counted.some((c) => c.status === 'fixed') ? 'fixed' : 'undecided';
}

/** A screenshot case's status: an approval whose screenshots no longer look the same counts as none. */
export const caseStatus = (
  entry: StatusDecision & { comments: readonly StatusComment[] },
  lapsed: boolean,
): ReviewStatus => reviewStatus(lapsed ? undefined : entry, entry.comments);

/** A design screen's status from its states' (and from what is said on states it no longer has):
    approved only when every one is; else changes, then fixed, else undecided. */
export function screenStatus(states: readonly ReviewStatus[]): ReviewStatus {
  if (states.length > 0 && states.every((s) => s === 'approved')) return 'approved';
  return (['changes', 'fixed'] as const).find((s) => states.includes(s)) ?? 'undecided';
}

/** What a writer of the old decision is told. */
export const noRequestChanges =
  'Request changes is no longer a decision: add a comment instead. An open comment shows as Changes requested.';
