import type { RevisionSummary } from './bundle.js';
import type { ReviewProgress } from './review-progress.js';

/** One published bundle: its label (the bundle's own revision), when it arrived and its counts. */
export interface RevisionInfo {
  id: string;
  label: string;
  createdAt: string;
  summary: RevisionSummary;
}

/** A project is one product under review; each pushed bundle becomes one of its revisions. */
export interface ProjectListing {
  id: string;
  name: string;
  createdAt: string;
  /** The newest revision and the manifest it was published with. */
  latest: (RevisionInfo & { manifestSha256: string }) | null;
}

/** A project as Home lists it: its newest revision with the review read against that revision. */
export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  latest: (RevisionInfo & { review: ReviewProgress }) | null;
}
