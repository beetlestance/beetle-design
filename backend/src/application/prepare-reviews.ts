/* Works out the review of each design at the version it opens at, before anyone asks: the first
   answer after a start reads every version an approval was made at (docs/system/services.md#memory).
   What is concluded stays in the caches the answers are made from; the answer itself is dropped. */
import { directoryOf } from '../domain/people.js';
import type { ProjectStore } from '../ports/project-store.js';
import { readDesignReview, type DesignReviewDeps } from './design-review.js';

export interface PrepareDeps extends Omit<DesignReviewDeps, 'directory'> {
  projects: Pick<ProjectStore, 'list'>;
}

/* The caches are bounded: more designs than this would only push each other out. */
const atMost = 5;

/** Prepares the designs worked on last, one after the other, until `stopping`; how many. */
export async function prepareReviews(deps: PrepareDeps, stopping: () => boolean): Promise<number> {
  const designs = (await deps.projects.list()).filter((p) => p.kind === 'design').slice(0, atMost);
  // Nobody is shown the answer, so nobody in it is looked up.
  const reading: DesignReviewDeps = { ...deps, directory: () => Promise.resolve(directoryOf([])) };
  let prepared = 0;
  for (const { id: project } of designs) {
    if (stopping()) break;
    const version = (await deps.designs.named(project)).at(-1)?.id;
    const read = await readDesignReview(reading, { project }, { screen: undefined, you: '', version });
    if (read.ok) prepared += 1;
  }
  return prepared;
}
