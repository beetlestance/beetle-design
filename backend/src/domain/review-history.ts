/* The history of a screenshot comment in a written review.json: the installation adds each fix,
   reopening and resolution and stamps it; a writer adds replies and, with a reopening, what is
   still wrong (docs/system/review.md#history). */
import { historyLimit, historyOf, repliesFull, withSteps, type HistoryStep } from '@beetle-design/contracts';
import { sameStamp } from './review-decision.js';
import type { ReviewComment } from './review.js';

type Entry = NonNullable<ReviewComment['history']>[number];

interface Writing {
  actor: { name: string };
  now: string;
  problems: string[];
}

const sameStep = (stored: Entry, sent: Entry | undefined): boolean =>
  sent !== undefined &&
  sent.kind === stored.kind &&
  sent.text === stored.text &&
  sent.revision === stored.revision &&
  sameStamp(sent.at, stored.at) &&
  sameStamp(sent.by, stored.by);

/** The entries the writer added after those stored; a history left out adds none. */
function added(stored: ReviewComment, sent: ReviewComment): Entry[] | undefined {
  if (!sent.history) return [];
  const known = stored.history ?? [];
  const kept = known.every((step, i) => sameStep(step, sent.history?.[i]));
  return kept ? sent.history.slice(known.length) : undefined;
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

/** `next`, the comment as it is about to be stored, with what this write adds to its history. */
export function withHistory(
  ctx: Writing,
  stored: ReviewComment,
  sent: ReviewComment,
  next: ReviewComment,
): ReviewComment {
  const entries = added(stored, sent);
  if (!entries) {
    ctx.problems.push(`Comment ${stored.id} changes its history; send it back as read, or leave it out.`);
    return next;
  }
  const why = refusal(stored, sent.status, entries);
  if (why) {
    ctx.problems.push(`Comment ${stored.id} ${why}.`);
    return next;
  }
  const stamp = { at: ctx.now, by: ctx.actor.name };
  const reason = entries.find((e) => e.kind === 'reopened')?.text;
  const steps: Entry[] = next.status === stored.status ? [] : [moved(next, stamp, reason)];
  for (const { kind, text } of entries)
    if (kind === 'replied' && text !== undefined) steps.push({ kind, ...stamp, text });
  if (steps.length === 0) return next;
  return { ...next, history: withSteps<Entry>({ ...stored, history: historyOf<Entry>(stored) }, ...steps) };
}
