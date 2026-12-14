/* Reviews stored before review.json version 2: comments named the bundle's revision label and
   decisions recorded no revision. Read once, they become version 2; the next write stores it.
   Resolutions written before the installation stored ids name a label; they are read the same way. */
import { decidedOn, type RevisionRef, type RevisionShots } from './review-anchors.js';
import type { ReviewCase, ReviewComment, ReviewFile } from './review.js';

export type { RevisionRef };

export const isLegacy = (file: ReviewFile): boolean => (file as { version: number }).version === 1;

export const isRevisionId = (value: string): boolean => /^[0-9a-f]{32}$/.test(value);

/** Whether any resolution still names its revision by label: written before the installation stored ids. */
export const hasLabelledResolutions = (file: ReviewFile): boolean =>
  Object.values(file.cases).some((entry) =>
    entry.comments.some((c) => c.resolution !== undefined && !isRevisionId(c.resolution.revision)),
  );

/**
 * The revision a stored label meant: the newest with that label pushed by the resolution's time,
 * else the first pushed after it (agents were told to name their next push). Undefined if none has it.
 */
function resolutionRevision(revisions: readonly RevisionRef[], label: string, at: string | undefined) {
  const named = revisions.filter((r) => r.label === label);
  const before = at === undefined ? [] : named.filter((r) => r.createdAt <= at);
  return (before.length > 0 ? before[before.length - 1] : named[0])?.id;
}

/** Resolutions that name a label, pointed at that revision by id; a label no revision has stays as written. */
export function upgradeResolutions(file: ReviewFile, revisions: readonly RevisionRef[]): ReviewFile {
  const cases: ReviewFile['cases'] = {};
  for (const [caseId, entry] of Object.entries(file.cases)) {
    const comments = entry.comments.map((c) => {
      if (!c.resolution || isRevisionId(c.resolution.revision)) return c;
      const revision = resolutionRevision(revisions, c.resolution.revision, c.resolution.at);
      return revision ? { ...c, resolution: { ...c.resolution, revision } } : c;
    });
    cases[caseId] = { ...entry, comments };
  }
  return { ...file, cases };
}

/** The newest revision pushed at or before `at`, else the oldest (`revisions` is oldest first, never empty). */
function revisionAt(revisions: readonly RevisionRef[], at: string | undefined): RevisionRef {
  const before = at === undefined ? [] : revisions.filter((r) => r.createdAt <= at);
  return (before.length > 0 ? before[before.length - 1] : revisions[0]) as RevisionRef;
}

/** A label becomes the revision with that label pushed by the comment's time; failing that, the one current then. */
function commentRevision(revisions: readonly RevisionRef[], comment: ReviewComment): string {
  const named = revisions.filter((r) => r.label === comment.revision);
  return revisionAt(named.length > 0 ? named : revisions, comment.at).id;
}

/** The revision each decided case was decided on: the one current when it was decided. */
export function legacyDecisionRevisions(file: ReviewFile, revisions: readonly RevisionRef[]): Map<string, string> {
  const on = new Map<string, string>();
  for (const [caseId, entry] of Object.entries(file.cases))
    if (entry.decision) on.set(caseId, revisionAt(revisions, entry.decidedAt).id);
  return on;
}

/**
 * Version 2 of a legacy review. `revisions` is the project's, oldest first and never empty;
 * `shots` answers for every revision `legacyDecisionRevisions` named.
 */
export function upgradeLegacy(
  file: ReviewFile,
  revisions: readonly RevisionRef[],
  shots: (revisionId: string) => RevisionShots | undefined,
): ReviewFile {
  const decisions = legacyDecisionRevisions(file, revisions);
  const cases: ReviewFile['cases'] = {};
  for (const [caseId, entry] of Object.entries(file.cases)) {
    const comments = entry.comments.map((c) => ({ ...c, revision: commentRevision(revisions, c) }));
    const revision = decisions.get(caseId);
    const byCase = revision === undefined ? undefined : shots(revision);
    const next: ReviewCase = { ...entry, comments };
    if (revision !== undefined && byCase) next.decidedOn = decidedOn(revision, byCase, caseId);
    cases[caseId] = next;
  }
  return { version: 2, product: file.product, cases };
}
