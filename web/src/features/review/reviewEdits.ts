/* The reviewer's changes to review.json, as edits that can be applied again to a newer copy of
   the file: after a 409 the screen refetches and re-applies the pending edit, or says plainly
   why it no longer fits. The installation checks the same rules (docs/system/review.md). */
import type { ReviewFile } from '@beetle-design/contracts';
import type { Shot } from './model.js';
import { caseOf, type Decision, type ReviewCase, type ReviewComment } from './reviewState.js';

/** The changed file, or a sentence saying why the edit no longer applies. */
export type EditResult = { ok: true; file: ReviewFile } | { ok: false; reason: string };
export type ReviewEdit = (file: ReviewFile) => EditResult;

export interface NewComment {
  caseId: string;
  /** The installation's id of the revision on screen. */
  revision: string;
  shot: Shot;
  text: string;
  pin?: { x: number; y: number } | undefined;
  /** Request changes in the same write. */
  requestChanges?: boolean;
}

function withCase(file: ReviewFile, caseId: string, change: (entry: ReviewCase) => ReviewCase): ReviewFile {
  return { ...file, cases: { ...file.cases, [caseId]: change(caseOf(file, caseId)) } };
}

/** A decision made on `revision`; the installation stamps `decidedAt` and `decidedBy` and
    records that revision's shots in `decidedOn`. */
function decided(entry: ReviewCase, decision: Decision, revision: string): ReviewCase {
  return { comments: entry.comments, decision, decidedOn: { revision } };
}

/** A new open comment on exactly the shot and image the reviewer sees. */
export function addComment(input: NewComment, id: string): ReviewEdit {
  return (file) => {
    const comment: ReviewComment = {
      id,
      revision: input.revision,
      shot: input.shot.id,
      sha256: input.shot.sha256,
      ...(input.pin ? { pin: input.pin } : {}),
      text: input.text,
      status: 'open',
    };
    const next = withCase(file, input.caseId, (entry) => {
      const added = { ...entry, comments: [...entry.comments, comment] };
      return input.requestChanges && entry.decision !== 'changes' ? decided(added, 'changes', input.revision) : added;
    });
    return { ok: true, file: next };
  };
}

/** Resolve or reopen a fixed comment: the only moves a reviewer makes. */
export function moveComment(caseId: string, commentId: string, to: 'resolved' | 'reopened'): ReviewEdit {
  return (file) => {
    const found = caseOf(file, caseId).comments.find((c) => c.id === commentId);
    if (!found) return { ok: false, reason: 'That comment is no longer in the review.' };
    if (found.status !== 'fixed')
      return { ok: false, reason: `That comment is now ${found.status}, so it can no longer be ${to}.` };
    const next = withCase(file, caseId, (entry) => ({
      ...entry,
      comments: entry.comments.map((c) => (c.id === commentId ? { ...c, status: to } : c)),
    }));
    return { ok: true, file: next };
  };
}

/** Approve or request changes on the revision on screen; requesting changes needs a comment in the
    case. The same decision on another revision is recorded again, with that revision's shots. */
export function decide(caseId: string, decision: Decision, revision: string): ReviewEdit {
  return (file) => {
    const entry = caseOf(file, caseId);
    if (decision === 'changes' && entry.comments.length === 0)
      return { ok: false, reason: 'Requesting changes needs a comment first.' };
    if (entry.decision === decision && entry.decidedOn?.revision === revision) return { ok: true, file };
    return { ok: true, file: withCase(file, caseId, (e) => decided(e, decision, revision)) };
  };
}

/** A new comment id in the schema's id pattern. */
export const newCommentId = () => `c-${crypto.randomUUID()}`;
