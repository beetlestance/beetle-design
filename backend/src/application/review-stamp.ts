/* Whether a review's answer can have changed, told without building it, for an asker that still
   holds the last one (docs/system/designs.md#asking-again). Everything the answer is made of is
   here: a new input to readDesignReview belongs here too. */
import { createHash, randomUUID } from 'node:crypto';
import { reviewActors } from '../domain/design-review.js';
import { peopleOf } from '../domain/people.js';
import type { PageAsked } from '../domain/review-page.js';
import type { Outcome } from '../domain/upload.js';
import { absent, type DesignReviewDeps, type ReviewBasis } from './design-review.js';
import type { Place } from './direction-files.js';

/* New with each start: a release, a restore or an import may answer differently from the same rows. */
const started = randomUUID();

interface Asked {
  screen: string | undefined;
  you: string;
  version?: string | undefined;
  page?: PageAsked | undefined;
}

/** The id of the version the answer is made at: a version's files never change. */
async function headOf(deps: DesignReviewDeps, { project, direction }: Place): Promise<string> {
  const found =
    direction === undefined
      ? await deps.designs.version(project, 'head')
      : await deps.directions.version(project, direction, 'head');
  return found?.id ?? 'head';
}

/** The names the answer would give the people the review has. */
async function namesIn(deps: DesignReviewDeps, review: ReviewBasis['review']) {
  const { comments, decisions, sorted, parts, interactions } = review;
  const approvers = [...parts, ...interactions].flatMap((p) => p.decidedBy ?? []);
  const actors = new Set([...reviewActors(comments, decisions, sorted), ...approvers]);
  return peopleOf(actors, await deps.directory(actors));
}

/** A tag that differs whenever the answer may, and what was read to make it, which the answer is
    then built from: the tag never says more than the body holds. */
export async function reviewStamp(
  deps: DesignReviewDeps,
  at: Place,
  asked: Asked,
): Promise<Outcome<{ tag: string; basis: ReviewBasis }>> {
  const gone = await absent(deps, at);
  if (gone) return gone;
  const basis = { head: await headOf(deps, at), review: await deps.designReviews.read(at.project, at.direction) };
  // Comparisons browsers made settle approvals; a direction has none.
  const results = at.direction === undefined ? await deps.results.stamp(at.project) : '';
  const made = [
    started,
    at.project,
    at.direction,
    asked.screen,
    asked.version,
    asked.page,
    asked.you,
    basis.head,
    results,
  ];
  const hash = createHash('sha256').update(JSON.stringify([made, basis.review, await namesIn(deps, basis.review)]));
  return { ok: true, value: { tag: `"${hash.digest('base64url')}"`, basis } };
}
