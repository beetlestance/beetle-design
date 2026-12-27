/* A case's decision in a written review.json: the installation records when, by whom, and on which revision with which shots (decision 016). */
import { decidedOn, sameShots, type Anchors, type DecidedOn } from './review-anchors.js';
import type { Actor, ReviewCase } from './review.js';
import { caseStatus, noRequestChanges } from './review-status.js';

export interface DecisionContext {
  actor: Actor;
  now: string;
  problems: string[];
  anchors: Anchors;
}

export type Decision = Pick<ReviewCase, 'decision' | 'decidedAt' | 'decidedBy' | 'decidedOn'>;

export const sameStamp = (sent: string | undefined, stored: string | undefined) =>
  sent === undefined || sent === stored;

const decisionOf = (entry: ReviewCase): Decision =>
  entry.decision && entry.decidedAt && entry.decidedBy
    ? {
        decision: entry.decision,
        decidedAt: entry.decidedAt,
        decidedBy: entry.decidedBy,
        ...(entry.decidedOn ? { decidedOn: entry.decidedOn } : {}),
      }
    : {};

/** A sent decidedOn matches the stored one when left out, or when it names the same revision and shots. */
const sameOn = (stored: DecidedOn | undefined, sent: DecidedOn | undefined) =>
  sent === undefined ||
  (stored?.revision === sent.revision && (sent.shots === undefined || sameShots(stored.shots, sent.shots)));

/** Another decision, or the same one made again on another revision. */
const redecides = (stored: ReviewCase, sent: ReviewCase) =>
  sent.decision !== stored.decision ||
  (sent.decision !== undefined &&
    sent.decidedOn !== undefined &&
    sent.decidedOn.revision !== stored.decidedOn?.revision);

/** The revision and shots a new decision records, from the revision's own manifest. */
function recordedOn(ctx: DecisionContext, caseId: string, sent: DecidedOn | undefined): DecidedOn | undefined {
  const revision = sent?.revision ?? ctx.anchors.current;
  const byCase = ctx.anchors.shots(revision);
  if (!byCase) {
    ctx.problems.push(`Case ${caseId} is decided on revision ${revision}, which is not a revision of this project.`);
    return undefined;
  }
  const on = decidedOn(revision, byCase, caseId);
  if (sent?.shots !== undefined && !sameShots(on.shots, sent.shots)) {
    ctx.problems.push(
      `Case ${caseId} sends shots that revision ${revision} does not have; leave decidedOn.shots out and the installation fills them.`,
    );
    return undefined;
  }
  return on;
}

/** An approval that no longer holds, made again: sent without its stamps. */
const approvesAgain = (stored: ReviewCase, sent: ReviewCase, lapsed: boolean) =>
  sent.decision === 'approved' &&
  stored.decision === 'approved' &&
  sent.decidedAt === undefined &&
  sent.decidedBy === undefined &&
  caseStatus(stored, lapsed) !== 'approved';

export function mergeDecision(ctx: DecisionContext, caseId: string, stored: ReviewCase, sent: ReviewCase): Decision {
  if (!redecides(stored, sent) && !approvesAgain(stored, sent, ctx.anchors.lapsed?.has(caseId) === true)) {
    const stamped = sameStamp(sent.decidedAt, stored.decidedAt) && sameStamp(sent.decidedBy, stored.decidedBy);
    if (!stamped || !sameOn(stored.decidedOn, sent.decidedOn))
      ctx.problems.push(`Case ${caseId} changes decidedAt, decidedBy or decidedOn; the installation sets them.`);
    return decisionOf(stored);
  }
  if (!sent.decision) return {};
  if (sent.decision === 'changes') {
    ctx.problems.push(`Case ${caseId}: ${noRequestChanges}`);
    return decisionOf(stored);
  }
  const on = recordedOn(ctx, caseId, sent.decidedOn);
  if (!on) return decisionOf(stored);
  return { decision: sent.decision, decidedAt: ctx.now, decidedBy: ctx.actor.name, decidedOn: on };
}
