/* The history of a screenshot comment in a written review.json: the installation adds each fix,
   reopening and resolution and stamps it; a writer adds replies and, with a reopening, what is
   still wrong, and may reword its own of those (docs/system/review.md#history). */
import { hasOwnWords, historyLimit, repliesFull, withSteps, type HistoryStep } from '@beetle-design/contracts';
import { sameStamp } from './review-decision.js';
import type { ReviewComment } from './review.js';

type Entry = NonNullable<ReviewComment['history']>[number];

interface Writing {
  actor: { name: string };
  now: string;
  problems: string[];
}

/** The same step as stored, whatever its words say. */
const sameStep = (stored: Entry, sent: Entry | undefined): sent is Entry =>
  sent !== undefined &&
  sent.kind === stored.kind &&
  sent.revision === stored.revision &&
  sameStamp(sent.at, stored.at) &&
  sameStamp(sent.by, stored.by);

/** Whether this writer may change the words of a stored step to these: their own reply or reopening,
    on a comment that is not resolved, in a write that leaves its status. */
const mayReword = (
  { actor }: Writing,
  { status }: ReviewComment,
  to: ReviewComment['status'],
  step: Entry,
  text: string | undefined,
): boolean =>
  status !== 'resolved' && to === status && step.by === actor.name && hasOwnWords(step) && Boolean(text?.trim());

/** The stored steps with the writer's reworded ones, and the entries added after them; a history left
    out changes and adds nothing. Undefined when a stored step is changed otherwise. */
function read(ctx: Writing, stored: ReviewComment, sent: ReviewComment) {
  const known = stored.history ?? [];
  if (!sent.history) return { kept: known, entries: [], reworded: false };
  let reworded = false;
  const kept: Entry[] = [];
  for (const [i, step] of known.entries()) {
    const now = sent.history[i];
    if (!sameStep(step, now)) return undefined;
    if (now.text === step.text) kept.push(step);
    else if (now.text !== undefined && mayReword(ctx, stored, sent.status, step, now.text)) {
      kept.push({ ...step, text: now.text });
      reworded = true;
    } else return undefined;
  }
  return { kept, entries: sent.history.slice(known.length), reworded };
}

/** Why the added entries are not this writer's to add; undefined when they are. */
function refusal(stored: ReviewComment, to: ReviewComment['status'], entries: readonly Entry[]) {
  const reopening = stored.status !== 'reopened' && to === 'reopened';
  const wrong = entries.filter((e) => e.kind !== 'replied' && !(e.kind === 'reopened' && reopening));
  if (wrong.length > 0 || entries.filter((e) => e.kind === 'reopened').length > 1)
    return 'adds a step the installation writes; add only replies, and one reopened with a reopening';
  if (entries.some((e) => e.text === undefined)) return 'adds a step with no text';
  if (entries.some((e) => e.at !== undefined || e.by !== undefined || e.revision !== undefined))
    return 'adds a step with at, by or revision; the installation sets them';
  const replies = entries.filter((e) => e.kind === 'replied').length;
  if (replies > 0 && to === 'resolved') return 'is resolved; it takes no reply';
  if (replies > 0 && repliesFull(stored, replies))
    return `has no room for more replies; a history holds ${historyLimit} steps`;
  return undefined;
}

/** The step a status move makes. */
function moved(
  next: ReviewComment,
  stamp: Required<Pick<HistoryStep, 'at' | 'by'>>,
  reason: string | undefined,
): Entry {
  if (next.status === 'fixed' && next.resolution) {
    const { note, revision } = next.resolution;
    return { kind: 'fixed', ...stamp, text: note, revision };
  }
  if (next.status === 'resolved') return { kind: 'resolved', ...stamp };
  return { kind: 'reopened', ...stamp, ...(reason !== undefined && { text: reason }) };
}

/** The steps this write adds: its status move, stamped, then its replies. */
function addedSteps(ctx: Writing, stored: ReviewComment, next: ReviewComment, entries: readonly Entry[]): Entry[] {
  const stamp = { at: ctx.now, by: ctx.actor.name };
  const reason = entries.find((e) => e.kind === 'reopened')?.text;
  const steps: Entry[] = next.status === stored.status ? [] : [moved(next, stamp, reason)];
  for (const { kind, text } of entries)
    if (kind === 'replied' && text !== undefined) steps.push({ kind, ...stamp, text });
  return steps;
}

/** `next`, the comment as it is about to be stored, with what this write changes in its history. */
export function withHistory(
  ctx: Writing,
  stored: ReviewComment,
  sent: ReviewComment,
  next: ReviewComment,
): ReviewComment {
  const history = read(ctx, stored, sent);
  if (!history) {
    ctx.problems.push(
      `Comment ${stored.id} changes its history; send it back as read, or leave it out. Only the text of your own reply or reopening changes, while the comment is not resolved and its status stays.`,
    );
    return next;
  }
  const { kept, entries, reworded } = history;
  const why = refusal(stored, sent.status, entries);
  if (why) {
    ctx.problems.push(`Comment ${stored.id} ${why}.`);
    return next;
  }
  const steps = addedSteps(ctx, stored, next, entries);
  if (steps.length === 0) return reworded ? { ...next, history: kept } : next;
  const before = reworded ? { ...stored, history: kept } : stored;
  return { ...next, history: withSteps<Entry>(before, ...steps) };
}
