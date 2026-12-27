/* Which screenshots are kept (docs/system/services.md#old-screenshots): each project's newest
   versions, and any older one that a comment still waiting or an approval that counts refers to. */
import type { ReviewCase, ReviewFile } from './review.js';

export type Keeping = 'newest' | 'all';

/** Versions of each project that keep their pictures whatever refers to them. */
export const keptVersions = 20;

/** The revisions a project's review holds on to: those of each comment that is open, reopened or
    fixed and not resolved (and of its fix), and those each approval not taken back was made on: newer
    screenshots are compared with it, and one a comment ended counts again if the comment is deleted. */
export function heldRevisions(file: ReviewFile): Set<string> {
  const held = new Set<string>();
  for (const entry of Object.values(file.cases)) {
    for (const comment of entry.comments) {
      if (comment.status === 'resolved') continue;
      held.add(comment.revision);
      if (comment.resolution) held.add(comment.resolution.revision);
    }
    if (entry.decision === 'approved' && entry.decidedOn) held.add(entry.decidedOn.revision);
  }
  return held;
}

/** The revision a case's approval or other decision is made on by this write, if it makes one. */
function decidedAnew(before: ReviewCase | undefined, after: ReviewCase): string | undefined {
  const on = after.decidedOn?.revision;
  const same = after.decidedAt === before?.decidedAt && on === before?.decidedOn?.revision;
  return same ? undefined : on;
}

/** The revisions a write judges anew: those of each comment it adds and each approval or other
    decision it makes. One whose pictures were cleared takes neither. */
export function judgedRevisions(stored: ReviewFile, written: ReviewFile): string[] {
  const known = new Set(Object.values(stored.cases).flatMap((c) => c.comments.map((comment) => comment.id)));
  const judged = new Set<string>();
  for (const [caseId, entry] of Object.entries(written.cases)) {
    for (const comment of entry.comments) if (!known.has(comment.id)) judged.add(comment.revision);
    const on = decidedAnew(Object.hasOwn(stored.cases, caseId) ? stored.cases[caseId] : undefined, entry);
    if (on) judged.add(on);
  }
  return [...judged];
}
