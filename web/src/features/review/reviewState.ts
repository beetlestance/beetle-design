/* The project's review (review.json, decision 016) read against the revision on screen: the
   review-file plan's checks on load, each case's review status, and the queue order. */
import type { ReviewFile } from '@beetle-design/contracts';
import type { QueueEntry, ReviewModel, Shot } from './model.js';
import { hasProblems } from './model.js';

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

/** One sentence on a fixed comment: whether the revision with the fix changed its screenshot. */
export function fixNote(check: FixCheck, label: string): string {
  if (check === 'unchanged')
    return `Fixed, but the screenshot in revision ${label} is the one this comment was made on.`;
  if (check === 'changed') return `Fixed, waiting for you: the screenshot changed in revision ${label}.`;
  if (check === 'removed') return `Fixed, waiting for you: revision ${label} does not have this shot.`;
  return 'Fixed, waiting for you.';
}

export const isOpen = (c: ReviewComment) => c.status === 'open' || c.status === 'reopened';

/** What a case's review says, in a few words for the queue and the Matrix row. */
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
  return { status: statusOf(file, caseId), open, fixed, changed };
}

export const STATUS_LABEL: Record<Status, string> = {
  approved: 'approved',
  changes: 'changes requested',
  fixed: 'fixed, check it',
  undecided: 'not reviewed',
};

/** The class of a case's status mark: a case nothing is recorded for has the empty one. */
export const markOf = (status: Status | undefined) => (status && status !== 'undecided' ? status : 'none');

/** Short marks for a case, with the status tone each is shown in; empty when nothing is recorded.
    A fixed case is said by its count of fixed comments. */
export function reviewMarks(r: CaseReview): [tone: string, text: string][] {
  const marks: [string, string][] = [];
  if (r.status === 'approved') marks.push(['is-ok', STATUS_LABEL.approved]);
  if (r.status === 'changes') marks.push(['is-warn', STATUS_LABEL.changes]);
  if (r.fixed) marks.push(['is-warn', `${r.fixed} fixed`]);
  if (r.open) marks.push(['', `${r.open} open`]);
  return marks;
}

export type ReviewGroup = 'waiting' | 'changed' | 'problems' | 'open' | 'rest';

/** The viewer plan's queue order: fixed comments waiting for the reviewer, then comments whose
    screenshot changed, then cases with problems, then open comments, then the rest. Within a
    group, section and manifest order as before. Section order, the alternative, is the case list
    as written; each case keeps its group for its marks. */
export function reviewQueue(
  model: ReviewModel,
  file: ReviewFile | undefined,
  by: 'review' | 'section' = 'review',
): QueueEntry[] {
  const order: ReviewGroup[] = ['waiting', 'changed', 'problems', 'open', 'rest'];
  const groupOf = (caseId: string): ReviewGroup => {
    const r = caseReview(model, file, caseId);
    if (r.fixed) return 'waiting';
    if (r.changed) return 'changed';
    if (hasProblems(model.problemsOf(caseId))) return 'problems';
    return r.open ? 'open' : 'rest';
  };
  const entries = model.bySection.map((item) => ({ item, group: groupOf(item.id) }));
  if (by === 'section') return entries;
  return order.flatMap((g) => entries.filter((e) => e.group === g));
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

/** One sentence saying which shots changed since the approval, or nothing when none did. */
export function decisionNote(
  model: ReviewModel,
  caseId: string,
  entry: ReviewCase,
  label: (shot: Shot) => string,
): string | undefined {
  const changes = decisionChanges(model, caseId, entry);
  if (changes.length === 0) return undefined;
  const names = changes.map((c) => {
    if (c.kind === 'removed' || !c.shot) return `${c.id} (removed)`;
    return c.kind === 'new' ? `${label(c.shot)} (new)` : label(c.shot);
  });
  return `The screenshot changed since you approved: ${names.join(', ')}.`;
}
