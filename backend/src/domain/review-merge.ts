/* Applies a written review.json to the stored review: the lifecycle rules of the review-file plan
   decide what each role may change, and the installation stamps who changed what and when. */
import { fail, type Outcome } from './upload.js';
import type { Anchors } from './review-anchors.js';
import { mergeDecision, sameStamp, type DecisionContext } from './review-decision.js';
import { withHistory } from './review-history.js';
import {
  commentCount,
  reviewLimits,
  transitions,
  type Actor,
  type Resolution,
  type ReviewCase,
  type ReviewComment,
  type ReviewFile,
} from './review.js';

interface Context extends DecisionContext {
  /** Stored comments by id, with their case. */
  known: Map<string, { caseId: string; comment: ReviewComment }>;
  seen: Set<string>;
  /** Own open comments the write leaves out. */
  deleted: Set<string>;
}

export interface Merged {
  file: ReviewFile;
  deleted: { id: string; caseId: string }[];
}

/** The writer's own unfixed comments that the written file no longer has. */
function deletions(known: Context['known'], sent: ReviewFile, actor: Actor): Merged['deleted'] {
  const kept = new Set(Object.values(sent.cases).flatMap((c) => c.comments.map((comment) => comment.id)));
  return [...known]
    .filter(([id, { comment }]) => !kept.has(id) && ownUnfixed(actor, comment))
    .map(([id, { caseId }]) => ({ id, caseId }));
}

const noCase: ReviewCase = { comments: [] };
const own = (cases: ReviewFile['cases'], id: string): ReviewCase =>
  Object.hasOwn(cases, id) ? (cases[id] ?? noCase) : noCase;
const anchors = ['revision', 'shot', 'sha256'] as const;

const unfixed = (c: ReviewComment) => c.status === 'open' || c.status === 'reopened';

/** The writer's own comment while it is not fixed or resolved: it may rewrite, delete or resolve it. */
const ownUnfixed = (actor: Actor, c: ReviewComment) => c.by === actor.name && unfixed(c);
const maxProblems = 5;

function refuse(problems: string[]): Outcome<never> {
  const more = problems.length > maxProblems ? ` And ${problems.length - maxProblems} more.` : '';
  const text = problems.slice(0, maxProblems).join(' ') + more;
  return fail(422, 'review_refused', text.length > 1000 ? `${text.slice(0, 997)}…` : text);
}

function index(file: ReviewFile): Context['known'] {
  const known: Context['known'] = new Map();
  for (const [caseId, entry] of Object.entries(file.cases))
    for (const comment of entry.comments) known.set(comment.id, { caseId, comment });
  return known;
}

function sameResolution(stored: Resolution | undefined, sent: Resolution | undefined): boolean {
  if (!stored || !sent) return stored === sent;
  return (
    stored.revision === sent.revision &&
    stored.note === sent.note &&
    sameStamp(sent.at, stored.at) &&
    sameStamp(sent.by, stored.by)
  );
}

/** The first field the reviewer saw or wrote that the sent comment changes. */
function changedAnchor(stored: ReviewComment, sent: ReviewComment): string | undefined {
  const field = anchors.find((key) => stored[key] !== sent[key]);
  if (field) return field;
  if (!sameStamp(sent.at, stored.at)) return 'at';
  if (!sameStamp(sent.by, stored.by)) return 'by';
  if (stored.pin?.x !== sent.pin?.x || stored.pin?.y !== sent.pin?.y) return 'pin';
  return undefined;
}

function refusedMove(actor: Actor, id: string, from: string, to: string): string {
  const rule = actor.fixes
    ? 'only an open or reopened comment is marked fixed, a fixed one resolved or reopened, and an open one resolved by its author or, signed in, an Admin'
    : 'a reviewer resolves or reopens a fixed comment, and resolves their own open one; an Admin resolves any';
  return `Comment ${id} cannot go from ${from} to ${to}: ${rule}.`;
}

/** An agent's fix, its revision named by label or id and stored as the id; refused if no revision matches. */
function agentFix(ctx: Context, stored: ReviewComment, status: ReviewComment['status'], sent: Resolution) {
  const revision = ctx.anchors.revisionNamed(sent.revision);
  if (revision === undefined) {
    ctx.problems.push(
      `Comment ${stored.id} is fixed in revision ${JSON.stringify(sent.revision)}, which this project does not have; push that revision first, then the review.`,
    );
    return stored;
  }
  return { ...stored, status, resolution: { revision, note: sent.note, at: ctx.now, by: ctx.actor.name } };
}

/** A comment sent with its stored status: nothing the installation set may differ. */
function unchangedStatus(ctx: Context, stored: ReviewComment, sent: ReviewComment, text: string): ReviewComment {
  const stamps = ['resolvedAt', 'resolvedBy', 'reopenedAt', 'reopenedBy'] as const;
  if (!sameResolution(stored.resolution, sent.resolution))
    ctx.problems.push(`Comment ${stored.id} changes its resolution without moving from open or reopened to fixed.`);
  else if (!stamps.every((key) => sameStamp(sent[key], stored[key])))
    ctx.problems.push(`Comment ${stored.id} changes ${stamps.join(', ')}; the installation sets them.`);
  return text === stored.text ? stored : { ...stored, text };
}

/** A writer's ordinary moves, and resolving an open comment: its author's, or a signed-in Admin's. */
const mayMove = (actor: Actor, stored: ReviewComment, to: ReviewComment['status']) =>
  transitions(actor).includes(`${stored.status}>${to}`) ||
  (to === 'resolved' && unfixed(stored) && (actor.settles || stored.by === actor.name));

/** The comment after the status move the writer asks for. */
function movedComment(ctx: Context, stored: ReviewComment, sent: ReviewComment): ReviewComment {
  if (!mayMove(ctx.actor, stored, sent.status)) {
    ctx.problems.push(refusedMove(ctx.actor, stored.id, stored.status, sent.status));
    return stored;
  }
  if (ctx.actor.fixes && sent.status === 'fixed' && sent.resolution)
    return agentFix(ctx, stored, sent.status, sent.resolution);
  if (!sameResolution(stored.resolution, sent.resolution))
    ctx.problems.push(`Comment ${stored.id} changes its resolution; only a fix writes one.`);
  if (sent.status === 'resolved')
    return { ...stored, status: sent.status, resolvedAt: ctx.now, resolvedBy: ctx.actor.name };
  return { ...stored, status: sent.status, reopenedAt: ctx.now, reopenedBy: ctx.actor.name };
}

function changedComment(ctx: Context, stored: ReviewComment, sent: ReviewComment): ReviewComment {
  const field = changedAnchor(stored, sent);
  if (field) {
    ctx.problems.push(`Comment ${stored.id} changes ${field}; it stays where it was pinned.`);
    return stored;
  }
  if (sent.text !== stored.text && !(ownUnfixed(ctx.actor, stored) && sent.status === stored.status)) {
    ctx.problems.push(`Comment ${stored.id} changes text; only its author does, while it is open.`);
    return stored;
  }
  const next =
    sent.status === stored.status ? unchangedStatus(ctx, stored, sent, sent.text) : movedComment(ctx, stored, sent);
  return withHistory(ctx, stored, sent, next);
}

/** Why a new comment does not point at a shot the named revision has, if it does not. */
function anchorProblem(ctx: Context, caseId: string, sent: ReviewComment): string | undefined {
  const byCase = ctx.anchors.shots(sent.revision);
  if (!byCase) return `Comment ${sent.id} names revision ${sent.revision}, which is not a revision of this project.`;
  const sha256 = byCase.get(caseId)?.get(sent.shot);
  if (sha256 === undefined)
    return `Comment ${sent.id} names shot ${sent.shot}, which case ${caseId} does not have in that revision.`;
  if (sha256 !== sent.sha256)
    return `Comment ${sent.id} names a SHA-256 that shot ${sent.shot} does not have in that revision.`;
  return undefined;
}

function newComment(ctx: Context, caseId: string, sent: ReviewComment): ReviewComment | undefined {
  if (sent.status !== 'open' || sent.resolution || sent.history?.length) {
    ctx.problems.push(`New comment ${sent.id} must be open, with no resolution and no history.`);
    return undefined;
  }
  const problem = anchorProblem(ctx, caseId, sent);
  if (problem) {
    ctx.problems.push(problem);
    return undefined;
  }
  const { id, revision, shot, sha256, pin, text } = sent;
  const where = { id, at: ctx.now, by: ctx.actor.name, revision, shot, sha256 };
  return { ...where, ...(pin ? { pin: { x: pin.x, y: pin.y } } : {}), text, status: 'open' };
}

function mergeComments(ctx: Context, caseId: string, stored: ReviewCase, sent: ReviewCase): ReviewComment[] {
  const updated = new Map<string, ReviewComment>();
  const added: ReviewComment[] = [];
  for (const comment of sent.comments) {
    const known = ctx.known.get(comment.id);
    if (ctx.seen.has(comment.id)) ctx.problems.push(`Comment ${comment.id} appears more than once.`);
    else if (known && known.caseId !== caseId)
      ctx.problems.push(`Comment ${comment.id} moved from case ${known.caseId} to ${caseId}.`);
    else if (known) updated.set(comment.id, changedComment(ctx, known.comment, comment));
    else {
      const fresh = newComment(ctx, caseId, comment);
      if (fresh) added.push(fresh);
    }
    ctx.seen.add(comment.id);
  }
  const kept = stored.comments.filter((c) => !ctx.deleted.has(c.id));
  return [...kept.map((c) => updated.get(c.id) ?? c), ...added];
}

/**
 * The review after `actor` writes `sent` over `stored`, or a 422 naming up to five problems.
 * A comment is left out only by its author, while it is open; its place never changes; only the
 * author rewrites its words; status moves as the writer may. New comments and decisions point at
 * shots the named revision has (`anchors`). Cases come out sorted, empty ones dropped.
 */
export function mergeReview(
  stored: ReviewFile,
  sent: ReviewFile,
  actor: Actor,
  now: string,
  anchors: Anchors,
): Outcome<Merged> {
  if (sent.product !== stored.product)
    return refuse([`This review is for ${JSON.stringify(sent.product)}, not ${JSON.stringify(stored.product)}.`]);
  const known = index(stored);
  const gone = deletions(known, sent, actor);
  const deleted = new Set(gone.map((d) => d.id));
  const ctx: Context = { actor, now, anchors, problems: [], known, seen: new Set(), deleted };
  const cases: ReviewFile['cases'] = {};
  for (const id of [...new Set([...Object.keys(stored.cases), ...Object.keys(sent.cases)])].sort()) {
    const before = own(stored.cases, id);
    const after = own(sent.cases, id);
    const comments = mergeComments(ctx, id, before, after);
    const decision = mergeDecision(ctx, id, before, after);
    if (comments.length > 0 || decision.decision) cases[id] = { ...decision, comments };
  }
  for (const [id, { caseId }] of ctx.known)
    if (!ctx.seen.has(id) && !deleted.has(id))
      ctx.problems.push(
        `Comment ${id} in case ${caseId} is missing; only its author deletes a comment, while it is open.`,
      );
  const file: ReviewFile = { version: 2, product: stored.product, cases };
  const count = commentCount(file);
  if (count > reviewLimits.comments)
    ctx.problems.push(`The review has ${count.toLocaleString('en')} comments; the limit is 50,000.`);
  return ctx.problems.length > 0 ? refuse(ctx.problems) : { ok: true, value: { file, deleted: gone } };
}
