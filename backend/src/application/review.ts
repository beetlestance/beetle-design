/* Reads and writes a project's review.json through one of its revisions (decision 014). */
import { emptyReview, reviewLimits, versionFromIfMatch, type Actor, type ReviewFile } from '../domain/review.js';
import type { StoredReview } from '../domain/review.js';
import { mergeReview } from '../domain/review-merge.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';

export interface ReviewDeps {
  projects: ProjectStore;
  reviews: ReviewStore;
  now: () => Date;
}

export interface ReviewWrite {
  projectId: string;
  revisionId: string;
  /** The request's If-Match header, as sent. */
  ifMatch: string | undefined;
  file: ReviewFile;
  actor: Actor;
}

const changed = () =>
  fail(409, 'review_changed', 'The review changed since it was read; pull it again and redo your changes.');

/** The review of the revision's project; version 0 and no cases when nobody has written one. */
export function readReview(deps: ReviewDeps, projectId: string, revisionId: string): Outcome<StoredReview> {
  const detail = deps.projects.revision(projectId, revisionId);
  if (!detail) return fail(404, 'revision_not_found', 'No such project or revision.');
  return { ok: true, value: deps.reviews.read(projectId) ?? { version: 0, file: emptyReview(detail.project.name) } };
}

/** Applies a written review if it was read at the current version and follows the lifecycle rules. */
export function writeReview(deps: ReviewDeps, request: ReviewWrite): Outcome<StoredReview> {
  if (request.ifMatch === undefined)
    return fail(428, 'precondition_required', 'Send If-Match with the ETag the review was read with.');
  const expected = versionFromIfMatch(request.ifMatch);
  if (expected === undefined) return fail(400, 'invalid_request', 'If-Match must be one ETag such as "v3".');
  const current = readReview(deps, request.projectId, request.revisionId);
  if (!current.ok) return current;
  if (current.value.version !== expected) return changed();
  const merged = mergeReview(current.value.file, request.file, request.actor, deps.now().toISOString());
  if (!merged.ok) return merged;
  const text = JSON.stringify(merged.value);
  if (text === JSON.stringify(current.value.file)) return current;
  if (new TextEncoder().encode(text).length > reviewLimits.bytes)
    return fail(413, 'review_too_large', 'The review would be larger than 8 MiB.');
  if (!deps.reviews.write(request.projectId, expected, merged.value, deps.now().toISOString())) return changed();
  return { ok: true, value: { version: expected + 1, file: merged.value } };
}
