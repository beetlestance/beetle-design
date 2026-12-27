/* The project's review (review.json, decision 016) read against the revision on screen: the
   review-file plan's checks on load, and each case's review status. */
import type { ReviewFile } from '@beetle-design/contracts';
import type { ReviewModel, Shot } from './model.js';

export type { ReviewFile };
export type ReviewCase = ReviewFile['cases'][string];
export type ReviewComment = ReviewCase['comments'][number];
export type CommentStatus = ReviewComment['status'];
export type Status = NonNullable<ReviewFile['statuses']>[string];

const EMPTY: ReviewCase = { comments: [] };

export function caseOf(file: ReviewFile | undefined, caseId: string): ReviewCase {
  return file && Object.hasOwn(file.cases, caseId) ? (file.cases[caseId] ?? EMPTY) : EMPTY;
}

/** The case's status as the installation says it (docs/system/review.md#status). */
export function statusOf(file: ReviewFile | undefined, caseId: string): Status {
  const statuses = file?.statuses;
  return (statuses && Object.hasOwn(statuses, caseId) ? statuses[caseId] : undefined) ?? 'undecided';
}

/** A signed-in account or a browser's session, as the installation counts them
    (docs/system/review.md#status). */
const isPerson = (actor: string) => actor === 'local' || actor === 'admin' || actor.startsWith('user:');

/** The case's screenshots are not those it was approved on. An approval made after this revision
    was uploaded is of a newer one, and stands. */
export function changedSinceApproval(model: ReviewModel, caseId: string, entry: ReviewCase): boolean {
  if (decisionChanges(model, caseId, entry).length === 0) return false;
  return Date.parse(entry.decidedAt ?? '') < Date.parse(model.revision.createdAt);
}

/** What the case's comments alone say: a person's open one, else a person's fixed one. */
function commentsStand(comments: ReviewComment[]): Status {
  const counted = comments.filter(
    (c) => isPerson(c.by ?? 'admin') || (c.reopenedBy !== undefined && isPerson(c.reopenedBy)),
  );
  if (counted.some(isOpen)) return 'changes';
  return counted.some((c) => c.status === 'fixed') ? 'fixed' : 'undecided';
}

/** Where the case stands on the revision on screen: the installation's status, but an approval of
    other screenshots than these no longer holds. */
export function standsAt(model: ReviewModel, file: ReviewFile | undefined, caseId: string): Status {
  const status = statusOf(file, caseId);
  if (status !== 'approved') return status;
  const entry = caseOf(file, caseId);
  return changedSinceApproval(model, caseId, entry) ? commentsStand(entry.comments) : status;
}

/** How a comment relates to the shot on screen: the plan's "Checks on load". */
export type CommentCheck = 'removed' | 'changed' | 'unchanged';

export function checkComment(model: ReviewModel, comment: ReviewComment): CommentCheck {
  const shot = model.shotById(comment.shot);
  if (!shot) return 'removed';
  return shot.sha256 === comment.sha256 ? 'unchanged' : 'changed';
}

/** How the shot commented on looks in the revision with the fix: compared exactly, by SHA-256 in
    that revision (decision 016). `unknown` while that revision loads, or when it is not known. */
export type FixCheck = 'changed' | 'unchanged' | 'removed' | 'unknown';

export function checkFix(
  comment: ReviewComment,
  sha256Of: ((shotId: string) => string | undefined) | undefined,
): FixCheck {
  if (!sha256Of) return 'unknown';
  const sha256 = sha256Of(comment.shot);
  if (sha256 === undefined) return 'removed';
  return sha256 === comment.sha256 ? 'unchanged' : 'changed';
}

/** What is off about a fixed comment's screenshot in the revision with the fix, named `name`;
    nothing when it changed, or is not known yet. */
export function fixNote(check: FixCheck, name: string): string | undefined {
  if (check === 'unchanged') return `Fixed, but the screenshot did not change in ${name}.`;
  return check === 'removed' ? `${name} does not have this screenshot.` : undefined;
}

export const isOpen = (c: ReviewComment) => c.status === 'open' || c.status === 'reopened';

/** What a case's review says, in a few words for the side panel and the Matrix row. */
export interface CaseReview {
  status: Status;
  open: number;
  /** Fixed comments the reviewer has to resolve or reopen. */
  fixed: number;
  /** Open comments whose screenshot changed since. */
  changed: number;
}

export function caseReview(model: ReviewModel, file: ReviewFile | undefined, caseId: string): CaseReview {
  const entry = caseOf(file, caseId);
  let open = 0;
  let fixed = 0;
  let changed = 0;
  for (const c of entry.comments) {
    if (c.status === 'fixed') fixed++;
    if (isOpen(c)) {
      open++;
      if (checkComment(model, c) === 'changed') changed++;
    }
  }
  return { status: standsAt(model, file, caseId), open, fixed, changed };
}

export const STATUS_LABEL: Record<Status, string> = {
  approved: 'approved',
  changes: 'changes requested',
  fixed: 'fixed, check it',
  undecided: 'not decided',
};

/** Short marks for a case, with the status tone each is shown in; empty when nothing is recorded.
    A fixed case is said by its count of fixed comments. */
export function reviewMarks(r: CaseReview): [tone: string, text: string][] {
  const marks: [string, string][] = [];
  if (r.status === 'approved') marks.push(['is-ok', STATUS_LABEL.approved]);
  if (r.status === 'changes') marks.push(['is-fail', STATUS_LABEL.changes]);
  if (r.fixed) marks.push(['is-warn', `${r.fixed} fixed`]);
  if (r.open) marks.push(['', `${r.open} open`]);
  return marks;
}

/** A shot whose image is not the one the decision was made on. */
export interface ShotChange {
  id: string;
  /** The shot in this revision; undefined when it was removed. */
  shot: Shot | undefined;
  kind: 'changed' | 'new' | 'removed';
}

/** The case's shots that differ from those recorded with its approval (decision 016). */
export function decisionChanges(model: ReviewModel, caseId: string, entry: ReviewCase): ShotChange[] {
  const recorded = entry.decidedOn?.shots;
  if (entry.decision !== 'approved' || !recorded) return [];
  const now = model.shotsOf(caseId);
  const changes: ShotChange[] = [];
  for (const shot of now) {
    if (!Object.hasOwn(recorded, shot.id)) changes.push({ id: shot.id, shot, kind: 'new' });
    else if (recorded[shot.id] !== shot.sha256) changes.push({ id: shot.id, shot, kind: 'changed' });
  }
  const here = new Set(now.map((s) => s.id));
  for (const id of Object.keys(recorded)) if (!here.has(id)) changes.push({ id, shot: undefined, kind: 'removed' });
  return changes;
}
